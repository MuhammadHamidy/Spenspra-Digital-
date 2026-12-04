# Build context: ./kesiswaan/backend_fr
FROM golang:1.25-alpine AS builder

WORKDIR /build
ENV GOPROXY=https://proxy.golang.org,direct

RUN apk add --no-cache git ca-certificates

COPY go.mod go.sum* ./
RUN for attempt in 1 2 3 4 5; do go mod download && exit 0; echo "Go dependency download failed ($attempt/5)" >&2; sleep 4; done; exit 1

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o kesiswaan ./cmd/server

FROM alpine:latest

WORKDIR /app
RUN apk add --no-cache ca-certificates tzdata wget
RUN addgroup -g 1000 kesiswaan && adduser -D -u 1000 -G kesiswaan kesiswaan

COPY --from=builder /build/kesiswaan .
COPY --from=builder /build/migrations ./migrations

RUN chown -R kesiswaan:kesiswaan /app
USER kesiswaan

EXPOSE 8080
CMD ["./kesiswaan"]
