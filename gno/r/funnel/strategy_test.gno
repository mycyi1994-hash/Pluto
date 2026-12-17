package funnel

import (
	"strings"
	"testing"

	zapmath "gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3"
	gnsmath "gno.land/p/gnoswap/gnsmath/v1"
)

func TestFundEveryUnit(t *testing.T) {
	for _, n := range []int64{1000000, 9223372036854775807} {
		for _, weights := range []string{"1,4,1", "1,0,9,0,4", "1,3,0,6,9,5,3,1,1"} {
			rows := splitBudget(n, -540, 540, 60, weights)
			var sold int64
			for i, r := range rows {
				rows[i].Swap = r.Budget / 2
				sold += rows[i].Swap
			}
			b := BlockPlan{Blocks: rows, Swap: sold}
			x := fundBlocks(b, n, n, true)
			y := fundBlocks(b, n, n, false)
			var totalX, totalY int64
			for i, r := range x {
				if r.x != y[i].y || r.y != y[i].x || r.x < 0 || r.y < 0 || (rows[i].Budget == 0 && r.y != 0) {
					t.Fatal("misallocated swap proceeds")
				}
				totalX += r.x
				totalY += r.y
			}
			if totalX != n-sold || totalY != n {
				t.Fatal("lost base units")
			}
		}
	}
}

func TestOneSidedFunding(t *testing.T) {
	rows := splitBudget(100, -60, 120, 60, "0,0,1")
	out := fundBlocks(BlockPlan{Blocks: rows}, 100, 0, true)
	if out[2].x != 100 || out[2].y != 0 {
		t.Fatal("wrong balance")
	}
}

func TestMintLimits(t *testing.T) {
	price := gnsmath.TickMathGetSqrtRatioAtTick(0)
	a, b := mintLimits(price, -60, 60, 1000000, 500000, 100)
	if a < 494990 || b < 494990 || a > 495000 || b > 495000 {
		t.Fatal("expected minima limited by the smaller side")
	}
	a, b = mintLimits(price, 60, 120, 1000000, 0, 100)
	if a < 989990 || b != 0 {
		t.Fatal("token0 range")
	}
	a, b = mintLimits(price, -120, -60, 0, 1000000, 100)
	if b < 989990 || a != 0 {
		t.Fatal("token1 range")
	}
	if zapmath.ApplySlippage(1, 100) != 0 || mintFloor(1, 100) != 1 || mintFloor(0, 100) != 0 {
		t.Fatal("dust rounding")
	}
}

func TestBatchValidation(t *testing.T) {
	if uniqueIDs(exitIDs("12,5,1")) != "12,5,1" || checkWindow(100, 0, 900) != 1200 {
		t.Fatal("batch or deadline")
	}
	guardTick(-10, 0, 10)
	verifyReserves(11, 22, 11, 22)
	checkFill("1", "1", "0", 1, 0, 1, 0)
}

func TestStrategyCopy(t *testing.T) {
	s := Strategy{TokenIn: wugnotKey, Lower: -60, Upper: 120, Band: 1000, Amount: 6000000, IDs: "12,13,14", Weights: "1,4,1"}
	id := saveStrategy(s)
	snapshot := GetStrategy(id)
	snapshot.Weights = "1,1,1"
	if GetStrategy(id).Weights != s.Weights || activeShare(s, 0) != "66.66%" || activeShare(s, 120) != "0%" || activeShare(s, 60) != "16.66%" {
		t.Fatal("snapshot or half-open range incorrect")
	}
	link := copyURL(s)
	if !strings.Contains(link, "weights=1%2C4%2C1") || strings.Contains(link, "12,13") {
		t.Fatal("copy contains old NFT or loses weights")
	}
	form := exitGroupForm(s, 50)
	if !strings.Contains(form, "ZapOutMany") || strings.Count(form, "Approve #") != 3 || strings.Contains(form, "ApprovalForAll") {
		t.Fatal("unsafe NFT approvals")
	}
	plan := BlockPlan{Blocks: splitBudget(s.Amount, s.Lower, s.Upper, 60, s.Weights), Swap: 2, RouteOut: 4}
	if !strings.Contains(blocksQuote(plan, wugnotKey, gnsKey, s.Amount, s.Band, s.Weights), "exec=\"ZapInBlocks\"") {
		t.Fatal("missing execution form")
	}
}

func TestBadMintLimit(t *testing.T)   { defer rejected(t); checkFill("1", "1", "1", 2, 0, 5, 5) }
func TestOverdraw(t *testing.T)       { defer rejected(t); checkFill("1", "10", "1", 2, 0, 5, 5) }
func TestNoMint(t *testing.T)         { defer rejected(t); checkFill("0", "2", "1", 2, 0, 5, 5) }
func TestNoProceeds(t *testing.T)     { defer rejected(t); fundBlocks(BlockPlan{Swap: 1}, 1, 0, true) }
func TestBadTotals(t *testing.T)      { defer rejected(t); fundBlocks(BlockPlan{}, 1, 0, true) }
func TestExpiredBatch(t *testing.T)   { defer rejected(t); checkWindow(100, 123, 124) }
func TestStaleBatch(t *testing.T)     { defer rejected(t); guardTick(101, 0, 100) }
func TestExcessSlip(t *testing.T)     { defer rejected(t); checkWindow(1001, 0, 0) }
func TestDuplicateBatch(t *testing.T) { defer rejected(t); exitIDs("1,3,1") }
func TestOversizeBatch(t *testing.T)  { defer rejected(t); exitIDs("1,2,3,4,5,6,7,8,9,10") }
func TestZeroID(t *testing.T)         { defer rejected(t); exitIDs("1,0") }
func TestAmbiguousID(t *testing.T)    { defer rejected(t); exitIDs("1,02") }
func TestNoApproval(t *testing.T)     { defer rejected(t); checkExit(ExitPlan{}, address(""), "") }
func TestWrongPool(t *testing.T) {
	defer rejected(t)
	checkExit(ExitPlan{Approved: true}, address(""), "other")
}
func TestOtherOwner(t *testing.T) {
	defer rejected(t)
	checkExit(ExitPlan{Approved: true}, address("g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8"), "")
}
func TestNoStrategy(t *testing.T) { defer rejected(t); GetStrategy(0) }

func TestWeightedDustIsNeverSilentlyDropped(t *testing.T) {
	defer rejected(t)
	priceBlocks(Plan{TickLower: 0, TickUpper: 180, SqrtPriceX96: "1"}, 2, "1,1,1", 60)
}

// Exercise the joint quote, aggregate swap allocation and pool mint rounding
// with a deterministic fixture. No router state or network is involved.
func TestStrategyQuoteToMintBothDirections(t *testing.T) {
	const tick = int32(13596)
	const amount = int64(2000000)
	price := gnsmath.TickMathGetSqrtRatioAtTick(tick)
	lo, hi := zapmath.RangeTicks(tick, 60, 1000)
	for _, direction := range []bool{true, false} {
		p := Plan{TickLower: lo, TickUpper: hi, CurrentTick: tick, SqrtPriceX96: price.Dec(),
			FeePips: 4500, ZeroForOne: direction}
		for _, weights := range []string{"20,80,20", "8,4,1,4,8", "1,3,6,9,10,9,6,3,1"} {
			b := priceBlocks(p, amount, weights, 60)
			if b.Swap <= 0 || b.Swap >= amount || b.SpotOut <= 0 {
				t.Fatal("missing aggregate swap")
			}
			for i, f := range fundBlocks(b, amount, b.SpotOut, direction) {
				r := b.Blocks[i]
				x, y := mintLimits(price, r.Lower, r.Upper, f.x, f.y, 0)
				if x+y == 0 || x > f.x || y > f.y || x < mintFloor(f.x, 100) || y < mintFloor(f.y, 100) {
					t.Fatalf("inconsistent mint budget for %s at %d: %d/%d vs %d/%d", weights, i, f.x, f.y, x, y)
				}
			}
		}
	}
}
