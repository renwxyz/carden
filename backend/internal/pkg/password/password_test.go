package password

import "testing"

func TestHashAndVerify(t *testing.T) {
	hash, err := Hash("S3cur3P@ssword!")
	if err != nil {
		t.Fatalf("Hash failed: %v", err)
	}
	if !Verify(hash, "S3cur3P@ssword!") {
		t.Fatal("expected Verify to succeed for matching password")
	}
	if Verify(hash, "wrong-password") {
		t.Fatal("expected Verify to fail for wrong password")
	}
}
