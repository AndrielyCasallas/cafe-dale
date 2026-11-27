package models

import (
	"math"
	"os"
	"testing"

	"golang.org/x/crypto/bcrypt"
	"regexp"
)

func TestWeightEquivalences(t *testing.T) {
	got := Equivalences(437.5)
	tests := []struct {
		name string
		got  float64
		want float64
	}{
		{"62.5kg bags", got.Bultos625, 7},
		{"70kg bags", got.Bultos70, 6.25},
		{"125kg cargas", got.Cargas125, 3.5},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if math.Abs(test.got-test.want) > 1e-9 {
				t.Fatalf("got %v, want %v", test.got, test.want)
			}
		})
	}
}

func TestPriceResponseEquivalences(t *testing.T) {
	got := ToPriceResponse(Price{PesoNegociadoKG: 125, PrecioPorKG: 1000, ValorTotal: 125000})
	if got.EquivalenciasPeso.Cargas125 != 1 {
		t.Fatalf("got %v cargas, want 1", got.EquivalenciasPeso.Cargas125)
	}
	if got.EquivalenciasValor.PorCarga125 != 125000 {
		t.Fatalf("got %v per carga, want 125000", got.EquivalenciasValor.PorCarga125)
	}
}

func TestSeedAccountPasswordHashes(t *testing.T) {
	sql, err := os.ReadFile("../../sql/init.sql")
	if err != nil {
		t.Fatal(err)
	}
	hashes := regexp.MustCompile(`\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}`).FindAll(sql, -1)
	if len(hashes) != 6 {
		t.Fatalf("found %d seed password hashes, want 6", len(hashes))
	}
	for i, hash := range hashes {
		if err := bcrypt.CompareHashAndPassword(hash, []byte("password")); err != nil {
			validHash, hashErr := bcrypt.GenerateFromPassword([]byte("password"), bcrypt.DefaultCost)
			if hashErr != nil {
				t.Fatal(hashErr)
			}
			t.Fatalf("seed password hash %d does not match password; a valid hash is %s", i+1, validHash)
		}
	}
}
