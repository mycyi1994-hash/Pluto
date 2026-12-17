package strategyreader

import (
	"testing"

	"gno.land/p/nt/grc721/v0"
	funnel "gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11"
	"gno.land/r/gnoswap/gnft"
	"gno.land/r/gnoswap/position"
	"gno.land/r/nt/grc20reg/v0"
)

type trade struct {
	in, other                        string
	id                               uint64
	ids                              string
	sold, received, refundX, refundY int64
	requoteIn, requoteOut, paid      int64
}

func roundTrip(t *testing.T, rlm realm, want trade) {
	reader, spender := rlm.Address(), funnel.Address()
	input, output := grc20reg.MustGet(want.in), grc20reg.MustGet(want.other)
	startIn, startOut := input.BalanceOf(reader), output.BalanceOf(reader)
	grc20reg.Approve(0, rlm, want.in, spender, deposit)
	sid, tag, sold, received, x, y := funnel.ZapInBlocks(cross(rlm), want.in, deposit, want.other, 3000, 1000, "1,4,1", 0, 100, 0)
	if sid != want.id || tag != "nfts:"+want.ids || sold != want.sold || received != want.received || x != want.refundX || y != want.refundY {
		t.Fatalf("unexpected entry %d, %s, sold %d for %d, refunds %d and %d", sid, tag, sold, received, x, y)
	}
	inRefund, outRefund := x, y
	if want.in == gns {
		inRefund, outRefund = y, x
	}
	if input.BalanceOf(reader) != startIn-deposit+inRefund || output.BalanceOf(reader) != startOut+outRefund ||
		input.Allowance(reader, spender) != 0 || input.BalanceOf(poolAddr) != deposit-sold-inRefund || output.BalanceOf(poolAddr) != received-outRefund {
		t.Fatal("entry debits, pool credits, refunds or token approval disagree")
	}
	checkReserves(t)
	s := funnel.GetStrategy(sid)
	if Count() != sid || funnel.TotalZaps() != int64(sid) || s.ID != sid || s.Owner != reader || s.Height != 123 || s.PoolPath != pair ||
		s.Weights != "1,4,1" || s.Amount != deposit || s.Band != 1000 || s.TokenIn != want.in || s.Tick != 0 || s.IDs != want.ids {
		t.Fatal("wrong caller or strategy snapshot")
	}
	// Quote a larger deposit at a new price. Restore the fixture price
	// before withdrawal because the pool fixture has no price impact.
	fixtureTick = 120
	tick, swap, out := Requote(sid, 2*deposit)
	fixtureTick = 0
	if tick != 120 || swap != want.requoteIn || out != want.requoteOut || Count() != sid || funnel.GetStrategy(sid) != s {
		t.Fatalf("wrong fresh quote or changed snapshot, tick %d, swap %d, output %d", tick, swap, out)
	}
	first := (sid-1)*3 + 1
	for id := first; id < first+3; id++ {
		if gnft.MustOwnerOf(tid(id)) != reader {
			t.Fatal("minted to the wrong owner")
		}
		if id == 3 {
			checkExitGuards(t, rlm, s)
		}
		must(gnft.Approve(cross(rlm), spender, tid(id)))
	}
	paid, left := funnel.ZapOutMany(cross(rlm), s.IDs, want.in, 0, 100, 0)
	if paid != want.paid || left != 0 || input.BalanceOf(reader) != startIn-deposit+inRefund+paid ||
		output.BalanceOf(reader) != startOut+outRefund || input.BalanceOf(poolAddr) != 0 || output.BalanceOf(poolAddr) != 0 {
		t.Fatalf("unreconciled group payout %d and remainder %d", paid, left)
	}
	checkReserves(t)
	for id := first; id < first+3; id++ {
		liq, err := position.GetPositionLiquidity(id)
		must(err)
		_, err = gnft.GetApproved(tid(id))
		if gnft.MustOwnerOf(tid(id)) != reader || liq != "0" || err != grc721.ErrTokenIdNotApproved {
			t.Fatal("NFT not returned empty and unapproved")
		}
	}
	if funnel.TotalExits() != int64(sid) || Count() != sid || funnel.GetStrategy(sid) != s {
		t.Fatal("exit changed history")
	}
	tick, swap, out = Requote(sid, deposit)
	if tick != 0 || swap != sold || out != received {
		t.Fatal("closed strategy is no longer reusable")
	}
	expectAbort(t, "position #"+string(tid(first))+" has no liquidity", func() {
		funnel.ZapOutMany(cross(rlm), s.IDs, want.in, 0, 100, 0)
	})
	t.Logf("%s strategy %d, %s, sold %d for %d, refunds %d/%d, paid %d", want.in, sid, tag, sold, received, x, y, paid)
}

func checkReserves(t *testing.T) {
	spender := funnel.Address()
	if grc20reg.MustGet(wug).BalanceOf(spender) != 17 || grc20reg.MustGet(gns).BalanceOf(spender) != 29 {
		t.Fatal("Funnel balances changed from their initial reserves")
	}
	for _, key := range []string{wug, gns} {
		tok := grc20reg.MustGet(key)
		if tok.Allowance(spender, poolAddr) != 0 || tok.Allowance(spender, routerAddr) != 0 {
			t.Fatal("temporary allowance remains")
		}
	}
}
