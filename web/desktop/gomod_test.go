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
	"golang.org/x/mod/semver"
)

// firstPartyPrefix names the module paths the project publishes itself.
const firstPartyPrefix = "github.com/jeremyhahn/"

// TestGoModHasNoFirstPartyReplace guards the standalone build: a replace of
// a first-party module (a local path into a repository this one no longer
// contains) never reaches main, so the module resolves every first-party
// dependency from its published tag.
func TestGoModHasNoFirstPartyReplace(t *testing.T) {
	data, err := os.ReadFile("go.mod")
	if err != nil {
		t.Fatalf("read go.mod: %v", err)
	}
	mf, err := modfile.ParseLax("go.mod", data, nil)
	if err != nil {
		t.Fatalf("parse go.mod: %v", err)
	}
	for _, r := range mf.Replace {
		if strings.HasPrefix(r.Old.Path, firstPartyPrefix) {
			t.Errorf("go.mod replaces first-party module %s => %s %s",
				r.Old.Path, r.New.Path, r.New.Version)
		}
	}
}

// TestGoModRequiresFirstPartyMinimums pins the floor of the first-party
// modules this lane bumped: none falls back below its bumped tag.
func TestGoModRequiresFirstPartyMinimums(t *testing.T) {
	data, err := os.ReadFile("go.mod")
	if err != nil {
		t.Fatalf("read go.mod: %v", err)
	}
	mf, err := modfile.ParseLax("go.mod", data, nil)
	if err != nil {
		t.Fatalf("parse go.mod: %v", err)
	}
	want := map[string]string{
		"github.com/jeremyhahn/go-enclave":  "v0.13.0-alpha",
		"github.com/jeremyhahn/go-objstore": "v0.9.2-alpha",
	}
	got := map[string]string{}
	for _, r := range mf.Require {
		got[r.Mod.Path] = r.Mod.Version
	}
	for path, v := range want {
		if got[path] == "" || semver.Compare(got[path], v) < 0 {
			t.Errorf("go.mod requires %s %q, want at least %s", path, got[path], v)
		}
	}
}
