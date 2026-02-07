# Specification

## Summary
**Goal:** Add first-class Spark (private) address support to wallet creation/import and wallet viewing flows, including proper validation, balance/history fetching, and correct Spark UI assets.

**Planned changes:**
- Add a Spark (private) wallet type option in the wallet creation/import flow that allows pasting/importing an `sm...` address and storing it in the local multi-wallet store as `addressType = "spark"` with the Spark address persisted in the encrypted payload.
- Validate imported Spark addresses via a backend `validateSparkAddress(sparkAddress)` call; block creation on failure and show a clear English validation error near the input.
- When a Spark wallet is active, use Spark-specific backend methods to fetch and display balance and transaction history (`fetchSparkBalance`, `fetchSparkTransactionHistory`), while transparent wallets continue using the existing transparent methods.
- Gate unsupported sending for Spark wallets by hiding/disable the send flow and showing an English explanation that Spark sending/signing is not supported in this version, with defensive prevention on submission.
- Fix Spark-related UI image references to use existing generated assets for the Spark icon and private badge (no missing filenames).

**User-visible outcome:** Users can import a Spark `sm...` address as a wallet, see its validated address, balance, and transaction history when selected, and are clearly prevented from sending from Spark wallets while transparent wallets continue to work as before.
