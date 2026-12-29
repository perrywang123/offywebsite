## MODIFIED Requirements

### Requirement: Isolated build CPU budget

All server deployment image builds SHALL explicitly select a project-specific docker-container BuildKit builder. The builder SHALL enforce a shared CPU CFS budget defaulting to one CPU across storefront/admin build tasks, with a validated host-only `DEPLOY_BUILD_CPUS` override. OCI build parallelism SHALL be one. The builder SHALL also enforce a hard memory ceiling defaulting to 3072 MiB on Docker engines reporting at least 7168 MiB of total RAM and 1536 MiB otherwise with a validated host-only `DEPLOY_BUILD_MEMORY_MB` override from 512 to 16384 MiB. Its total memory-plus-swap limit SHALL equal its memory limit. Running application/worker service resource settings, public ports, persistent business volumes, and independent admin deployment scope SHALL remain unchanged. The builder SHALL load built images to the local Docker image store and preserve its private build cache between releases without changing the user's global default builder.

#### Scenario: Full release on a two-core server

- **WHEN** the operator executes the existing full deployment command
- **THEN** both requested image builds use the same explicitly selected builder with one aggregate CPU and bounded memory by default, and service replacement starts only after successful capped builds and existing backups

#### Scenario: Independent backend release

- **WHEN** the operator deploys only the management system
- **THEN** only admin is built using the capped CPU/memory builder, and the storefront is not rebuilt or restarted

#### Scenario: Builder memory exceeded

- **WHEN** a build exceeds the dedicated builder's memory limit
- **THEN** the build can fail within its cgroup without removing limits or replacing the storefront as a recovery action

#### Scenario: Default on the eight GB server

- **WHEN** an image build uses the automatic budget on a Docker host with 7,681 MiB total memory
- **THEN** require at least 3,584 MiB available including reserve for the 3,072 MiB limit, or refuse the build and recommend a verified prebuilt image
- **AND** never increase an explicitly selected budget or retry by dropping caps
