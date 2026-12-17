// Package strategyreader demonstrates a second realm consuming a Funnel strategy.
// It needs neither approval nor custody. It is excluded from the Funnel upload.
package strategyreader

import funnel "gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11"

func Count() uint64 { return funnel.StrategyCount() }

// Requote uses a new caller-selected amount and the current pool price.
// A strategy snapshot does not transfer ownership of any underlying position.
func Requote(id uint64, amount int64) (int32, int64, int64) {
	s := funnel.GetStrategy(id)
	other := "gno.land/r/gnoswap/gns.GNS"
	if s.TokenIn == other {
		other = "gno.land/r/gnoland/wugnot.wugnot"
	}
	b := funnel.MakeBlockPlan(s.TokenIn, amount, other, 3000, s.Band, s.Weights)
	return b.Tick, b.Swap, b.RouteOut
}
