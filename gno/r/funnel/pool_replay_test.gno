package funnel

import (
	u256 "gno.land/p/gnoswap/uint256/v1"
	"testing"
)

// GnoSwap direct-call simulations recorded 2026-12-17 via web/test/poolReplay.ts.
// Each row stores actual token usage reported by .app/simulate. The ending
// sqrt price is a local estimate. No v11 execution or gas result is implied.
func TestPoolReplay(t *testing.T) {
	for _, c := range []struct {
		network                string
		tick, lo, hi           int32
		zeroForOne             bool
		before, after, weights string
		sold, received         int64
		used                   []funding
	}{
		{"Mainnet", 14076, 13020, 15060, true, "160155435011642896034023729476", "160155434934560530362160584844", "10,96,10", 1086065, 4417972,
			[]funding{{0, 701357}, {741521, 3716607}, {172414, 0}}},
		{"Mainnet", 14076, 13020, 15060, true, "160155435011642896034023729476", "160155434934383771539369700030", "10,54,96,54,10", 1088555, 4428102,
			[]funding{{0, 363203}, {0, 1961296}, {340017, 2103603}, {482143, 0}, {89285, 0}}},
		{"Mainnet", 14076, 13020, 15060, true, "160155435011642896034023729476", "160155434935901989587574603641", "10,26,54,83,96,83,54,26,10", 1067164, 4341086,
			[]funding{{0, 184067}, {0, 478572}, {0, 993960}, {0, 1527755}, {150031, 1156732}, {375565, 0}, {244344, 0}, {117647, 0}, {45249, 0}}},
		{"Onyx", 13545, 12480, 14520, true, "155952631191853578493650249902", "155936939448368770821766916997", "10,96,10", 1104569, 4260088,
			[]funding{{0, 664964}, {723017, 3554537}, {172414, 0}}},
		{"Onyx", 13545, 12480, 14520, true, "155952631191853578493650249902", "155936893500095270290089180774", "10,54,96,54,10", 1107804, 4272562,
			[]funding{{0, 344356}, {0, 1859522}, {320768, 2019906}, {482143, 0}, {89285, 0}}},
		{"Onyx", 13545, 12480, 14520, true, "155952631191853578493650249902", "155937262654276341321689556653", "10,26,54,83,96,83,54,26,10", 1081816, 4172342,
			[]funding{{0, 174516}, {0, 453740}, {0, 942384}, {0, 1448481}, {135379, 1110240}, {375565, 0}, {244344, 0}, {117647, 0}, {45249, 0}}},
		{"Onyx", 13545, 12480, 14520, false, "155952631191853578493650249902", "155955928093572462537890866867", "10,96,10", 899105, 231003,
			[]funding{{0, 172414}, {186260, 928481}, {44298, 0}}},
		{"Onyx", 13545, 12480, 14520, false, "155952631191853578493650249902", "155955909402448302007336296437", "10,54,96,54,10", 894008, 229693,
			[]funding{{0, 89286}, {0, 482143}, {82467, 534563}, {123875, 0}, {22940, 0}}},
		{"Onyx", 13545, 12480, 14520, false, "155952631191853578493650249902", "155956001136808556228723957922", "10,26,54,83,96,83,54,26,10", 919025, 236121,
			[]funding{{0, 45249}, {0, 117647}, {0, 244344}, {0, 375566}, {34706, 298169}, {96492, 0}, {62778, 0}, {30227, 0}, {11626, 0}}},
	} {
		p := Plan{TickLower: c.lo, TickUpper: c.hi, CurrentTick: c.tick, SqrtPriceX96: c.before, FeePips: 4500, ZeroForOne: c.zeroForOne}
		b := priceBlocks(p, 2000000, c.weights, 60)
		if b.Swap != c.sold || len(b.Blocks) != len(c.used) {
			t.Fatal(c.network, "allocation differs from pool replay")
		}
		s := u256.MustFromDecimal(c.after)
		for i, f := range fundBlocks(b, 2000000, c.received, c.zeroForOne) {
			r, u := b.Blocks[i], c.used[i]
			minX, minY := mintLimits(s, r.Lower, r.Upper, f.x, f.y, 100)
			if minX+minY == 0 || u.x < minX || u.y < minY || !sufficientFill(s, f, u.x, u.y) {
				t.Fatal(c.network, c.weights, "rejected simulated band", i)
			}
		}
	}
}
