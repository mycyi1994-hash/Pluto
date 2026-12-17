package funnel

import "testing"

func TestBlockBudgetConserved(t *testing.T) {
	for _, amount := range []int64{1, 2, 13, 19999999, 9223372036854775807} {
		rows := splitBudget(amount, -960, 1080, 60, "3,0,10,90,100,81,10,0,3")
		var sum int64
		edge := int32(-960)
		for i, r := range rows {
			if r.Lower != edge || r.Upper%60 != 0 || r.Upper <= r.Lower || r.Budget < 0 || ((i == 1 || i == 7) && r.Budget != 0) {
				t.Fatal("invalid band")
			}
			edge = r.Upper
			sum += r.Budget
		}
		if edge != 1080 || sum != amount {
			t.Fatal("budget or tick coverage lost")
		}
	}
}
func TestBlockDustTiebreak(t *testing.T) {
	rows := splitBudget(5, 0, 180, 60, "1,1,1")
	if rows[0].Budget != 2 || rows[1].Budget != 2 || rows[2].Budget != 1 {
		t.Fatal("unstable remainder")
	}
}
func TestFiveBlockSpacing(t *testing.T) {
	rows := splitBudget(100, 0, 420, 60, "10,20,40,20,10")
	if rows[2].Budget != 40 || rows[2].Lower != 180 || rows[2].Upper != 240 {
		t.Fatal("incorrect tick rounding")
	}
}
func rejected(t *testing.T) {
	if recover() == nil {
		t.Fatal("accepted invalid input")
	}
}
func TestEmptyWeights(t *testing.T)       { defer rejected(t); splitBudget(1, 0, 180, 60, "0,0,0") }
func TestOverweight(t *testing.T)         { defer rejected(t); splitBudget(1, 0, 180, 60, "1,101,2") }
func TestInvalidTickSpacing(t *testing.T) { defer rejected(t); splitBudget(1, 0, 181, 60, "1,1,1") }
func TestTooNarrow(t *testing.T)          { defer rejected(t); splitBudget(1, 0, 120, 60, "1,1,1") }
func TestNegativeWeight(t *testing.T)     { defer rejected(t); splitBudget(1, 0, 180, 60, "1,-1,1") }
func TestSettlementReserveLoss(t *testing.T) {
	defer rejected(t)
	verifySettlement(address(""), 1, 1, 0, 0, 0)
}

func TestSettlementRejectsDust(t *testing.T) {
	defer rejected(t)
	verifySettlement(address(""), 1, 0, 1, 0, 2)
}
func TestInvalidApproval(t *testing.T) {
	defer rejected(t)
	approveURL(wugnotKey, 0)
}
func TestUnknownApproval(t *testing.T) {
	defer rejected(t)
	approveURL("gno.land/r/unknown.Token", 1)
}
