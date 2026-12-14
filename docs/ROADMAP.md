# Atalier delivery roadmap

Baseline reviewed on 14 December 2026 at `cbf138f`. The catalog, product pages and email accounts exist. Verify the current branch before planning. The [backlog](BACKLOG.md) tracks assignments and dependencies. Future phases are proposals for Thomas to prioritize.

| Phase | Outcome | Evidence before moving on |
| --- | --- | --- |
| 1. Accounts and testing | Customers can register, sign in and sign out reliably. The team can check a clean checkout. | Account flow tests pass, session revocation is verified and CI runs without production credentials. |
| 2. Shopping bag | Guests and members can manage a bag and keep it through login. | Tests cover ownership, stock changes, price changes and repeated merges. |
| 3. Orders and checkout | A customer can place a test order and view it later. | Verify server totals, immutable order prices, atomic stock updates and safe retries. |
| 4. Payments | A test payment updates the correct order once. | Verify webhook signatures, duplicate delivery, cancellation and failure recovery in test mode. |
| 5. Store operations | Staff can manage products and customers can find them. | Review staff permissions, catalog changes, search and mobile accessibility. |
| 6. Staging and operations | The team can deploy, observe and recover a staging instance. | Demonstrate a deployment, rollback, alert and restore using isolated data. |

## How we work

Thomas prioritizes outcomes and approves architecture, implementation plans and final changes. Codex coordinates scope, checks dependencies, independently reviews the actual diff and verifies results. Claude implements approved tasks and fixes verified findings.

1. Choose a [backlog item](BACKLOG.md). Confirm the working directory, branch, baseline and Git status. Read local project instructions and the relevant role brief.
2. Agree on acceptance criteria and ownership of shared files. Record the [plan](plans/README.md) and any [architecture decision](architecture/decisions/README.md) that needs approval.
3. After approval, implement in the assigned worktree. Coordinate changes to the lockfile, schema, migrations, auth actions and shared UI. Worktrees share external services, so use isolated test data.
4. Claude reports changed files, checks and limitations. Codex checks the diff including untracked files, records the [review](reviews/README.md) and sends confirmed issues back to Claude.
5. Thomas approves final changes and commits. Obtain explicit approval before pushing, changing production, performing destructive operations or migrating shared databases.
6. Keep the same session through review and fixes. Claude saves a [short handoff](plans/README.md#feature-handoff) and Codex verifies it before closing the task.
7. After integration, assign the next feature on a fresh branch from the agreed baseline. Start a new Claude session in the correct worktree. Provide the task ID, role brief and only relevant handoffs. Do not resume or fork the previous feature's conversation.

Do not copy secrets into plans, prompts, reviews or logs. Keep private environment files outside Git.
