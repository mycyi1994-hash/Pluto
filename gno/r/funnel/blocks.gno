package funnel

import (
	"strconv"
	"strings"

	zapmath "gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3"
	gnsmath "gno.land/p/gnoswap/gnsmath/v1"
	u256 "gno.land/p/gnoswap/uint256/v1"
	"gno.land/r/gnoswap/gnft"
	"gno.land/r/gnoswap/pool"
	"gno.land/r/gnoswap/router"
)

// Block is a capital budget, not an equal share of liquidity units.
type Block struct {
	Lower  int32
	Upper  int32
	Budget int64
	Swap   int64
}

type BlockPlan struct {
	PoolPath string
	Tick     int32
	Blocks   []Block
	Swap     int64
	SpotOut  int64
	RouteOut int64
}

// MakeBlockPlan is a read-only first pass for other realms. Use 3, 5 or 9
// comma-separated weights, e.g. "1,4,1". RouteOut uses the router's dry swap.
// The browser also solves for the post-swap mix and simulates the final batch.
func MakeBlockPlan(tokenIn string, amount int64, other string, fee uint32, band int64, weights string) BlockPlan {
	p := MakePlan(tokenIn, amount, other, fee, band)
	spacing, err := pool.GetFeeAmountTickSpacing(fee)
	checkErr(err)
	rows := splitBudget(amount, p.TickLower, p.TickUpper, spacing, weights)
	s := u256.MustFromDecimal(p.SqrtPriceX96)
	result := BlockPlan{PoolPath: p.PoolPath, Tick: p.CurrentTick, Blocks: rows}
	for i, row := range rows {
		if row.Budget == 0 {
			continue
		}
		n := zapmath.SwapAmount(s, gnsmath.TickMathGetSqrtRatioAtTick(row.Lower),
			gnsmath.TickMathGetSqrtRatioAtTick(row.Upper), row.Budget, p.ZeroForOne, p.FeePips)
		rows[i].Swap = n
		result.Swap += n
	}
	if result.Swap > 0 {
		result.SpotOut = zapmath.QuoteOut(s, result.Swap, p.ZeroForOne, p.FeePips)
		route := tokenIn + ":" + other + ":" + strconv.FormatUint(uint64(fee), 10)
		_, out, err := router.DrySwapRoute(tokenIn, other, strconv.FormatInt(result.Swap, 10), "EXACT_IN", route, "100", "0")
		checkErr(err)
		result.RouteOut = mustParseInt(out)
	}
	return result
}

// splitBudget rounds boundaries to the nearest spacing and allocates
// indivisible base units in descending order of fractional remainder.
func splitBudget(amount int64, lo, hi, step int32, weights string) []Block {
	if amount <= 0 || lo < zapmath.MinTick || hi > zapmath.MaxTick || lo >= hi || step <= 0 || lo%step != 0 || hi%step != 0 || len(weights) > 35 {
		panic("funnel: invalid block range or amount")
	}
	parts := strings.Split(weights, ",")
	n := int32(len(parts))
	width := (hi - lo) / step
	if (n != 3 && n != 5 && n != 9) || width < n {
		panic("funnel: select 3, 5 or 9 blocks and a wider range")
	}
	w := make([]int64, len(parts))
	var total int64
	for i, part := range parts {
		v, err := strconv.ParseUint(part, 10, 8)
		if err != nil || v > 100 {
			panic("funnel: weight outside 0-100")
		}
		w[i] = int64(v)
		total += w[i]
	}
	if total == 0 {
		panic("funnel: empty allocation")
	}
	rows := make([]Block, len(parts))
	left := amount
	lower := lo
	for i, v := range w {
		upper := lo + ((int32(i+1)*width+n/2)/n)*step
		// Divide first to keep amount*v inside the int64 domain.
		budget := (amount/total)*v + (amount%total)*v/total
		rows[i] = Block{Lower: lower, Upper: upper, Budget: budget}
		lower = upper
		left -= budget
		w[i] = (amount % total) * v % total
	}
	for ; left > 0; left-- {
		best := 0
		for i, r := range w {
			if r > w[best] {
				best = i
			}
		}
		rows[best].Budget++
		w[best] = -1
	}
	return rows
}

// Fail atomically if an external pool or token violates settlement invariants.
func verifySettlement(caller address, id uint64, start0, start1, end0, end1 int64) {
	if start0 != end0 || start1 != end1 {
		panic("funnel: settlement changed reserve balances")
	}
	owner, err := gnft.OwnerOf(tokenID(id))
	checkErr(err)
	if owner != caller {
		panic("funnel: position was not returned")
	}
}
