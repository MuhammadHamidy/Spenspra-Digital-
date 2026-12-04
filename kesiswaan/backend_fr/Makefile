.PHONY: build run test tidy

build:
	go build ./...

run:
	go run ./cmd/server

test:
	go test -v -count=1 ./...

tidy:
	go mod tidy
