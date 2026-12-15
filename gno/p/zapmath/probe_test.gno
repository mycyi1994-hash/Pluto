package zapmath

import (
	"testing"

	gnsmath "gno.land/p/gnoswap/gnsmath/v1"
)

func TestProbe(t *testing.T) {
	if gnsmath.TickMathGetSqrtRatioAtTick(0).ToString() != "79228162514264337593543950336" {
		t.Fatal(gnsmath.TickMathGetSqrtRatioAtTick(0).ToString())
	}
}
