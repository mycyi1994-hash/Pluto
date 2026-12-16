package zapmath

import "testing"

func expectFailure(t *testing.T) {
	if recover() == nil {
		t.Fatal("expected invalid input to be rejected")
	}
}

func TestZeroDenominator(t *testing.T)  { defer expectFailure(t); TickDeltaForRatio(2, 0) }
func TestZeroSpacing(t *testing.T)      { defer expectFailure(t); FullRange(0) }
func TestNegativeSpacing(t *testing.T)  { defer expectFailure(t); RangeTicks(0, -1, 100) }
func TestTickAboveMaximum(t *testing.T) { defer expectFailure(t); RangeTicks(MaxTick+1, 60, 300) }
func TestTickBelowMinimum(t *testing.T) { defer expectFailure(t); RangeTicks(MinTick-1, 60, 300) }
func TestZeroWidthRejected(t *testing.T) {
	defer expectFailure(t)
	RangeValues(sqrtAt(1), sqrtAt(0), sqrtAt(0))
}
func TestInvertedRangeRejected(t *testing.T) {
	defer expectFailure(t)
	RangeValues(sqrtAt(1), sqrtAt(1), sqrtAt(-1))
}
func TestZeroInputRejected(t *testing.T) {
	defer expectFailure(t)
	SwapAmount(sqrtAt(0), sqrtAt(-60), sqrtAt(60), 0, true, 3000)
}
func TestExcessiveSwapFee(t *testing.T) {
	defer expectFailure(t)
	SwapAmount(sqrtAt(0), sqrtAt(-60), sqrtAt(60), 1, true, FeeDenominator)
}
func TestNegativePairRejected(t *testing.T) {
	defer expectFailure(t)
	SwapAmountPair(sqrtAt(0), sqrtAt(-60), sqrtAt(60), 0, -1, 0)
}
func TestPairAtFullFee(t *testing.T) {
	defer expectFailure(t)
	SwapAmountPair(sqrtAt(0), sqrtAt(-60), sqrtAt(60), 1, 1, FeeDenominator)
}
func TestQuoteOverflow(t *testing.T) {
	defer expectFailure(t)
	QuoteOut(sqrtAt(1000), maxInt64, true, 0)
}
func TestReverseQuoteOverflow(t *testing.T) {
	defer expectFailure(t)
	QuoteOut(sqrtAt(-1000), maxInt64, false, 0)
}
func TestMaxInputSlippage(t *testing.T) {
	if ApplySlippage(maxInt64, 5000) != maxInt64/2 {
		t.Fatal("overflow")
	}
}
func TestMaxInputConservation(t *testing.T) {
	for _, dir := range []bool{true, false} {
		n := SwapAmount(sqrtAt(0), sqrtAt(-600), sqrtAt(600), maxInt64, dir, 4500)
		if n <= 0 || n >= maxInt64 || (maxInt64-n)+n != maxInt64 {
			t.Fatal("lost principal")
		}
	}
}
func TestExtremeDiff(t *testing.T) {
	if AbsDiff(-2147483648, 2147483647) != 4294967295 {
		t.Fatal("int32 subtraction wrapped")
	}
}
func TestReciprocalSwapCosts(t *testing.T) {
	for _, tick := range []int32{-24000, 0, 14076, 27000} {
		s := sqrtAt(tick)
		out := QuoteOut(s, 100000000, true, 4500)
		back := QuoteOut(s, out, false, 4500)
		if back >= 100000000 || back < 98000000 {
			t.Fatal("inconsistent reciprocal price")
		}
	}
}
func TestRangeMonotonicity(t *testing.T) {
	for _, tick := range []int32{-13596, 0, 14076} {
		a, b := tick, tick
		for _, bps := range []uint64{1, 50, 500, 1000, 9900} {
			lo, hi := RangeTicks(tick, 60, bps)
			if lo > a || hi < b || lo%60 != 0 || hi%60 != 0 {
				t.Fatal("wider band lost coverage")
			}
			a, b = lo, hi
		}
	}
}
