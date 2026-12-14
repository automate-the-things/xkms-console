package main

import (
	"os"
	"strings"
	"testing"

	"golang.org/x/mod/modfile"
	"golang.org/x/mod/semver"
)

const firstPartyPrefix = "github.com/jeremyhahn/"

func parseGoMod(t *testing.T) *modfile.File {
	t.Helper()
	data, err := os.ReadFile("go.mod")
	if err != nil {
		t.Fatalf("read go.mod: %v", err)
	}
	f, err := modfile.Parse("go.mod", data, nil)
	if err != nil {
		t.Fatalf("parse go.mod: %v", err)
	}
	return f
}

// The module builds standalone: no first-party module is replaced (a
// replace never reaches main).
func TestGoModHasNoFirstPartyReplace(t *testing.T) {
	for _, r := range parseGoMod(t).Replace {
		if strings.HasPrefix(r.Old.Path, firstPartyPrefix) {
			t.Errorf("go.mod replaces first-party module %s => %s", r.Old.Path, r.New.Path)
		}
	}
}

// First-party modules are required at least at the versions issue #3 names.
func TestGoModFirstPartyMinimumVersions(t *testing.T) {
	want := map[string]string{
		"github.com/jeremyhahn/go-enclave":  "v0.13.0-alpha",
		"github.com/jeremyhahn/go-objstore": "v0.9.2-alpha",
	}
	got := map[string]string{}
	for _, r := range parseGoMod(t).Require {
		got[r.Mod.Path] = r.Mod.Version
	}
	for path, min := range want {
		v, ok := got[path]
		if !ok {
			t.Errorf("go.mod does not require %s", path)
			continue
		}
		if semver.Compare(v, min) < 0 {
			t.Errorf("go.mod requires %s %s, want >= %s", path, v, min)
		}
	}
}
