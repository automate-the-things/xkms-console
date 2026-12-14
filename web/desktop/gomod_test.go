// Copyright (c) 2026 Jeremy Hahn
// Copyright (c) 2026 Automate The Things, LLC
//
// This file is part of go-xkms.
//
// go-xkms is dual-licensed:
//
// 1. GNU Affero General Public License v3.0 (AGPL-3.0)
//    See LICENSE file or visit https://www.gnu.org/licenses/agpl-3.0.html
//
// 2. Commercial License
//    Contact licensing@automatethethings.com for commercial licensing options.

package main

import (
	"os"
	"strings"
	"testing"

	"golang.org/x/mod/modfile"
)

// firstPartyPrefix is the module path prefix of the project's own modules.
const firstPartyPrefix = "github.com/jeremyhahn/"

// TestGoModHasNoFirstPartyReplace keeps the module buildable on its own: a
// replace of a first-party module (such as a local path into a parent
// directory that this repository does not carry) never reaches main.
func TestGoModHasNoFirstPartyReplace(t *testing.T) {
	data, err := os.ReadFile("go.mod")
	if err != nil {
		t.Fatalf("read go.mod: %v", err)
	}
	f, err := modfile.Parse("go.mod", data, nil)
	if err != nil {
		t.Fatalf("parse go.mod: %v", err)
	}
	for _, r := range f.Replace {
		if strings.HasPrefix(r.Old.Path, firstPartyPrefix) {
			t.Errorf("go.mod replaces first-party module %s => %s", r.Old.Path, r.New.Path)
		}
		if modfile.IsDirectoryPath(r.New.Path) {
			t.Errorf("go.mod replaces %s with local path %s", r.Old.Path, r.New.Path)
		}
	}
}

// TestGoModRequiresCurrentFirstPartyModules pins the first-party releases
// this module was moved to, so a stale pin is caught here and not by the
// dependency-currency pump.
func TestGoModRequiresCurrentFirstPartyModules(t *testing.T) {
	data, err := os.ReadFile("go.mod")
	if err != nil {
		t.Fatalf("read go.mod: %v", err)
	}
	f, err := modfile.Parse("go.mod", data, nil)
	if err != nil {
		t.Fatalf("parse go.mod: %v", err)
	}
	want := map[string]string{
		"github.com/jeremyhahn/go-enclave":  "v0.13.0-alpha",
		"github.com/jeremyhahn/go-objstore": "v0.9.2-alpha",
	}
	got := map[string]string{}
	for _, r := range f.Require {
		got[r.Mod.Path] = r.Mod.Version
	}
	for path, version := range want {
		if got[path] != version {
			t.Errorf("go.mod requires %s %q, want %s", path, got[path], version)
		}
	}
}
