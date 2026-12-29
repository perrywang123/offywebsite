## ADDED Requirements

### Requirement: Single-writer live replication stage

An explicitly prepared source SHALL maintain transactional change tracking using built-in SQLite operations compatible with existing writers. It SHALL retain the only active writers, jobs and customer traffic. Online snapshots SHALL include an identity and boundary from the same read. A receiver SHALL accept only authenticated peers over a private channel, store encrypted, atomically committed state, verify integrity and foreign keys and reject the wrong source, divergent base, rollback, corruption or missing tracking. No receiver shall gain editing rights during this stage.

#### Scenario: Lost link and lost acknowledgements

- **WHEN** the receiver becomes unreachable and writes continue, or an acknowledgement is lost
- **THEN** the sender resumes from verified receiver state using cumulative changed blocks, including updates and deletes, and confirms the exact source state without reapplying changes or interrupting storefront writes

#### Scenario: Safe activation and rollback

- **WHEN** enabling the live reader and replication
- **THEN** retain a consistent checked backup and previous release, verify the independent reader before replacement, and require an independent restore and verified catch-up before handover
- **AND** keep old editing and worker ownership until a separately fenced handover, with no fallback to stale business data or DNS-only cutover
