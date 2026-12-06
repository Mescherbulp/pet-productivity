// This file intentionally creates a Go module boundary.
// It keeps Go tooling from scanning frontend/node_modules (which contains Go
// sources from npm packages) when running `go build ./...` / `go mod tidy`.
module github.com/mescherbulp/pet-productivity/frontend

go 1.26.3
