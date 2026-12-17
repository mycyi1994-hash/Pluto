package strategyreader

import (
	"chain"
	"testing"
	"time"

	funnel "gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11"
	"gno.land/r/gnoswap/gnft"
	"gno.land/r/nt/grc20reg/v0"
)

const readerPath = "gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/strategyreader/v1"

// Use an origin distinct from the reader to catch a change from immediate
// caller to origin authority. Only the *_test.gno caller can move assets.
func TestRealmRoundTrip(cur realm, t *testing.T) {
	ctx := testing.GetContext()
	ctx.Time = time.Unix(10000, 0)
	ctx.Height = 123
	testing.SetContext(ctx)
	testing.SetOriginCaller(chain.PackageAddress("gno.land/r/demo/visitor"))
	runReader(cross(cur), t)
}

func runReader(cur realm, t *testing.T) {
	reader := cur.Address()
	if reader != chain.PackageAddress(readerPath) || reader == cur.Previous().Address() || reader == funnel.Address() || Count() != 0 {
		t.Fatal("expected an empty Funnel and a distinct caller realm")
	}
	setupMarket(cross(cur), reader)
	checkEntryGuards(t, cur)
	roundTrip(t, cur, trade{
		in: wug, other: gns, id: 1, ids: "1,2,3",
		sold: 55580, received: 55329, refundX: 3, refundY: 2,
		requoteIn: 111160, requoteOut: 111993, paid: 99495,
	})
	roundTrip(t, cur, trade{
		in: gns, other: wug, id: 2, ids: "4,5,6",
		sold: 44565, received: 44364, refundX: 2, refundY: 3,
		requoteIn: 89131, requoteOut: 87670, paid: 99594,
	})
	if funnel.UniqueUsers() != 1 || len(funnel.PositionsOf(cur.Previous().Address())) != 0 || len(funnel.PositionsOf(reader)) != 6 {
		t.Fatal("positions must be recorded against the reader only")
	}
	// Run this last. Gno 1.9 test revive captures the abort but does not
	// model transaction rollback of writes made by the exchange.
	misdirectMint = true
	grc20reg.Approve(0, cur, wug, funnel.Address(), deposit/2)
	expectAbort(t, "position was not returned", func() {
		funnel.ZapInBlocks(cross(cur), wug, deposit/2, gns, 3000, 1000, "1,4,1", 0, 100, 0)
	})
	if Count() != 2 || funnel.TotalZaps() != 2 {
		t.Fatal("recorded a strategy despite a misdirected NFT")
	}
}

func expectAbort(t *testing.T, want string, f func()) {
	// A crossed realm abort bypasses recover. Check the exact failure and
	// separately assert that preflight failures left the ledgers untouched.
	if got := revive(f); got != "funnel: "+want {
		t.Fatalf("expected Funnel to reject %q, got %v", want, got)
	}
}

func checkEntryGuards(t *testing.T, rlm realm) {
	approve := func(n int64) { grc20reg.Approve(0, rlm, wug, funnel.Address(), n) }
	enter := func(ref int32, slip, deadline int64) {
		funnel.ZapInBlocks(cross(rlm), wug, deposit, gns, 3000, 1000, "1,4,1", ref, slip, deadline)
	}
	expectAbort(t, "unknown strategy", func() { Requote(1, deposit) })
	approve(deposit - 1)
	expectAbort(t, "insufficient allowance", func() { enter(0, 100, 0) })
	approve(deposit)
	expectAbort(t, "deadline passed", func() { enter(0, 100, 9999) })
	expectAbort(t, "invalid slippage", func() { enter(0, 1001, 0) })
	expectAbort(t, "stale price, refresh the quote", func() { enter(101, 100, 0) })
	expectAbort(t, "quoted range moved", func() { enter(60, 100, 0) })
	expectAbort(t, "unsupported strategy pool or band", func() {
		funnel.ZapInBlocks(cross(rlm), wug, deposit, gns, 500, 1000, "1,4,1", 0, 100, 0)
	})
	expectAbort(t, "deposit too small for a weighted range", func() {
		funnel.ZapInBlocks(cross(rlm), wug, 2, gns, 3000, 1000, "1,1,1", 0, 100, 0)
	})
	testing.SetOriginSend(chain.Coins{{Denom: "ugnot", Amount: 1}})
	expectAbort(t, "do not send native coins; wrap GNOT into wugnot first", func() { enter(0, 100, 0) })
	testing.SetOriginSend(nil)
	x := grc20reg.MustGet(wug)
	if Count() != 0 || funnel.TotalZaps() != 0 || gnft.TotalSupply() != 0 || x.Allowance(rlm.Address(), funnel.Address()) != deposit ||
		x.BalanceOf(rlm.Address()) != deposit || grc20reg.MustGet(gns).BalanceOf(rlm.Address()) != deposit {
		t.Fatal("failed preflight changed reader funds, allowance, NFTs or records")
	}
	checkReserves(t)
}

func checkExitGuards(t *testing.T, rlm realm, s funnel.Strategy) {
	exit := func(ids string) { funnel.ZapOutMany(cross(rlm), ids, wug, 0, 100, 0) }
	expectAbort(t, "duplicate position", func() { exit("1,2,1") })
	expectAbort(t, "expected 2 to 9 canonical IDs", func() { exit("1,02") })
	expectAbort(t, "stale price, refresh the quote", func() {
		funnel.ZapOutMany(cross(rlm), "1,2", wug, -101, 100, 0)
	})
	// The first two NFTs are approved. A missing final approval must stop
	// the whole group before the first transfer or withdrawal.
	expectAbort(t, "approve each position NFT first", func() { exit(s.IDs) })
	expectAbort(t, "position is not owned by caller", func() { exitAsOrigin(cross(rlm), s.IDs) })
	if funnel.TotalExits() != 0 {
		t.Fatal("recorded a rejected exit")
	}
	for id := uint64(1); id <= 3; id++ {
		p := funnel.MakeExitPlan(id, wug)
		if p.Owner != s.Owner || p.Liquidity == "0" || p.Approved != (id < 3) {
			t.Fatal("partial withdrawal or changed NFT approval")
		}
	}
	checkReserves(t)
}

func exitAsOrigin(cur realm, ids string) {
	testing.SetOriginCaller(testing.GetContext().OriginCaller)
	funnel.ZapOutMany(cross(cur), ids, wug, 0, 100, 0)
}
