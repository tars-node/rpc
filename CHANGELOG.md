# Changelog

## v2.0.18 (2026-12-18)

- Handle push frames on shared RPC connections and lock the stream dependency for clean npm installs.
- 支持共享 RPC 连接的消息推送，锁定 stream 依赖以支持全新安装。

## [2.0.17] - 2026-12-08

### Changed

- Upgrade the `@tars/stream` dependency to `2.1.2`.

### Verification

- Validate the declared and installed `@tars/stream` version in the dependency tests.

## [2.0.16] - 2026-12-08

### Added

- Added incremental frame decoding for fragmented and coalesced RPC packets.
- Added unit coverage for protocol framing, lifecycle safety, dependency versions, and failover behavior.

### Changed

- Upgraded the `@tars/*` runtime dependencies, including `@tars/stream` to `2.1.0`.
- Made TCP/UDP transport failures immediately mark the affected node inactive.
- Returned unsent requests to the shared queue so they can be dispatched to another healthy node.
- Tightened default failure detection and recovery intervals for faster failover.
- Corrected JSON response argument handling and improved endpoint lifecycle cleanup.

### Verification

- Full test suite: 30 passing.
