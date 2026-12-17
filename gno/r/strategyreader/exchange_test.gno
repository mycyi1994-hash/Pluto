package strategyreader

// GnoSwap's proxy realms have no active implementation in a fresh VM.
// Register just the operations needed for a fixed-price round trip. All
// balances, approvals and NFT transfers use the real GRC20 and GNFT ledgers.

import (
	"chain"
	"strconv"
	"testing"

	zapmath "gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3"
	gnsmath "gno.land/p/gnoswap/gnsmath/v1"
	u256 "gno.land/p/gnoswap/uint256/v1"
	"gno.land/p/nt/grc20/v0"
	"gno.land/p/nt/grc721/v0"
	funnel "gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11"
	"gno.land/r/gnoswap/gnft"
	"gno.land/r/gnoswap/pool"
	"gno.land/r/gnoswap/position"
	"gno.land/r/gnoswap/router"
	"gno.land/r/nt/grc20reg/v0"
)

const (
	wug     = "gno.land/r/gnoland/wugnot.wugnot"
	gns     = "gno.land/r/gnoswap/gns.GNS"
	pair    = wug + ":" + gns + ":3000"
	deposit = 100000
)

var (
	poolAddr      = chain.PackageAddress("gno.land/r/gnoswap/pool")
	routerAddr    = chain.PackageAddress("gno.land/r/gnoswap/router")
	fixtureTick   int32
	misdirectMint bool
)

// Only this setup frame needs test realm identities. The caller remains
// strategyreader for approvals and every cross(cur) into Funnel.
func setupMarket(cur realm, reader address) {
	for _, asset := range []struct {
		path, symbol string
		reserve      int64
	}{
		{"gno.land/r/gnoland/wugnot", "wugnot", 17},
		{"gno.land/r/gnoswap/gns", "GNS", 29},
	} {
		testing.SetRealm(testing.NewCodeRealm(asset.path))
		tok, ledger := grc20.NewToken(asset.symbol, asset.symbol, 6, 0, cur)
		grc20reg.Register(cross(cur), tok, "")
		must(ledger.Mint(reader, deposit))
		must(ledger.Mint(routerAddr, deposit))
		must(ledger.Mint(funnel.Address(), asset.reserve))
	}
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/gnoswap/pool/fixture"))
	pool.RegisterInitializer(cross(cur), func(_ int, rlm realm, store pool.IPoolStore) pool.IPool { return localPool{} })
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/gnoswap/router/fixture"))
	router.RegisterInitializer(cross(cur), func(_ int, rlm realm, store router.IRouterStore) router.IRouter { return localRouter{} })
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/gnoswap/position/fixture"))
	position.RegisterInitializer(cross(cur), func(_ int, rlm realm, store position.IPositionStore) position.IPosition { return &localPositions{} })
}

func must(err error) {
	if err != nil {
		panic(err)
	}
}

func units(s string) int64 {
	n, err := strconv.ParseInt(s, 10, 64)
	must(err)
	return n
}

type localPool struct{ pool.IPool }

func (localPool) ExistsPoolPath(path string) bool         { return path == pair }
func (localPool) GetSlot0Tick(path string) (int32, error) { return fixtureTick, nil }
func (localPool) GetSlot0SqrtPriceX96(path string) (*u256.Uint, error) {
	return gnsmath.TickMathGetSqrtRatioAtTick(fixtureTick), nil
}
func (localPool) GetFeeAmountTickSpacing(fee uint32) (int32, error) { return 60, nil }

func (localPool) Mint(_ int, rlm realm, x, y string, fee uint32, lo, hi int32, liquidity string, payer address) (string, string) {
	a, b := gnsmath.GetAmountsForLiquidity(gnsmath.TickMathGetSqrtRatioAtTick(fixtureTick),
		gnsmath.TickMathGetSqrtRatioAtTick(lo), gnsmath.TickMathGetSqrtRatioAtTick(hi), u256.MustFromDecimal(liquidity))
	if !a.IsZero() {
		grc20reg.TransferFrom(0, rlm, x, payer, rlm.Address(), units(a.Dec()))
	}
	if !b.IsZero() {
		grc20reg.TransferFrom(0, rlm, y, payer, rlm.Address(), units(b.Dec()))
	}
	return a.Dec(), b.Dec()
}

func (localPool) Collect(_ int, rlm realm, x, y string, fee uint32, to address, lo, hi int32, a, b string) (string, string) {
	if a != "0" {
		grc20reg.Transfer(0, rlm, x, to, units(a))
	}
	if b != "0" {
		grc20reg.Transfer(0, rlm, y, to, units(b))
	}
	return a, b
}

type localRouter struct{ router.IRouter }

func (localRouter) GetSwapFee() uint64 { return 15 }

func (localRouter) DrySwapRoute(in, out, amount, kind, route, quote, limit string) (string, string, error) {
	if kind != "EXACT_IN" || route != in+":"+out+":3000" || quote != "100" {
		panic("unexpected test route")
	}
	received := zapmath.QuoteOut(gnsmath.TickMathGetSqrtRatioAtTick(fixtureTick), units(amount), in == wug, 4500)
	return amount, strconv.FormatInt(received, 10), nil
}

func (r localRouter) ExactInSwapRoute(_ int, rlm realm, in, out, amount, route, quote, min string, deadline int64, referrer string) (string, string) {
	_, received, err := r.DrySwapRoute(in, out, amount, "EXACT_IN", route, quote, min)
	must(err)
	if units(min) <= 0 || units(received) < units(min) {
		panic("invalid swap minimum")
	}
	payer := rlm.Previous().Address()
	grc20reg.TransferFrom(0, rlm, in, payer, rlm.Address(), units(amount))
	grc20reg.Transfer(0, rlm, out, payer, units(received))
	return amount, received
}

type localPosition struct {
	lo, hi          int32
	liquidity, a, b string
}

type localPositions struct {
	position.IPosition
	rows []localPosition
}

func tid(id uint64) grc721.TokenID { return grc721.TokenID(strconv.FormatUint(id, 10)) }

func (p *localPositions) Mint(_ int, rlm realm, x, y string, fee uint32, lo, hi int32,
	wantX, wantY, minX, minY string, deadline int64, to address, referrer string) (uint64, string, string, string) {
	liquidity := gnsmath.GetLiquidityForAmounts(gnsmath.TickMathGetSqrtRatioAtTick(fixtureTick),
		gnsmath.TickMathGetSqrtRatioAtTick(lo), gnsmath.TickMathGetSqrtRatioAtTick(hi),
		u256.MustFromDecimal(wantX), u256.MustFromDecimal(wantY)).Dec()
	a, b := pool.Mint(cross(rlm), x, y, fee, lo, hi, liquidity, rlm.Previous().Address())
	if units(a) < units(minX) || units(b) < units(minY) {
		panic("invalid mint minimum")
	}
	p.rows = append(p.rows, localPosition{lo, hi, liquidity, a, b})
	id := uint64(len(p.rows))
	if misdirectMint {
		to = poolAddr
	}
	gnft.Mint(cross(rlm), to, tid(id))
	return id, liquidity, a, b
}

func (p *localPositions) GetPositionOwner(id uint64) (address, error)  { return gnft.OwnerOf(tid(id)) }
func (p *localPositions) GetPositionPoolKey(id uint64) (string, error) { return pair, nil }
func (p *localPositions) GetPositionLiquidity(id uint64) (string, error) {
	return p.rows[id-1].liquidity, nil
}
func (p *localPositions) GetPositionTicks(id uint64) (int32, int32, error) {
	return p.rows[id-1].lo, p.rows[id-1].hi, nil
}

func (p *localPositions) DecreaseLiquidity(_ int, rlm realm, id uint64, liquidity, minX, minY string, deadline int64) (uint64, string, string, string, string, string, string) {
	row := p.rows[id-1]
	owner := rlm.Previous().Address()
	if liquidity != row.liquidity || gnft.MustOwnerOf(tid(id)) != owner {
		panic("missing NFT or wrong liquidity")
	}
	pool.Collect(cross(rlm), wug, gns, 3000, owner, row.lo, row.hi, row.a, row.b)
	p.rows[id-1].liquidity = "0"
	return id, liquidity, "0", "0", row.a, row.b, pair
}
