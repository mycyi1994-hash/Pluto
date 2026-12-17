package strategyreader

import "testing"

func TestFreshRealm(t *testing.T) {
	if Count() != 0 {
		t.Fatal("unexpected strategy in empty test state")
	}
}
