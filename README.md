# Sibyl V2

A GenLayer parametric insurance oracle.

This is a parametric coverage workflow: policies, triggers and public evidence are converted into a GenLayer-readable decision path.

## Sibyl Brief

- Project folder: `projects/13-sibyl`
- Frontend: static browser app
- Contract package: `contracts/` plus `deployment.json`
- Build status: Schema-valid (43558 bytes, 24 write + 20 view); clean redeploy + 21 write smoke txs finalized incl 4 GenLayer reasoning calls and legacy UI open/underwrite/settle/cancel; 38/38 read tests passed; app.js repointed.
- QA notes: Upgraded from a compact auto-settling insurance MVP into Sibyl V2. Smoke: set_policy_standard / draft_policy / add_obligation / two add_evidence calls / reserve_item / open_review / review_policy_with_genlayer / open_challenge_window / submit_challenge / re...

## Contract Receipt

- Network: studionet (61999)
- Contract: [0xeefA6242387E4aEF1cbD7092EE78a7f43B6b2359](https://explorer-studio.genlayer.com/contracts/0xeefA6242387E4aEF1cbD7092EE78a7f43B6b2359)
- Deploy tx: [0x4fc66347...92f491](https://explorer-studio.genlayer.com/tx/0x4fc6634778a5190f65e8a3f5ccc310b6d4aef042d26fd73d9ba6ca677e92f491)
- Deployed at: 2026-06-23T23:23:31.808Z
- Smoke writes recorded: 21

## Coverage Mechanics

- Primary source: `contracts/sibyl_v2.py` (43,558 bytes)
- Public write/action methods: 25
- Read methods: 20
- GenLayer features: live web rendering, LLM adjudication, validator-comparative consensus, indexed storage, append-only collections

Typical flow: `open_policy` -> `submit` -> `review` -> `resolve_challenge_with_genlayer` -> `open_challenge_window` -> `submit_appeal` -> `archive_policy`

Useful reads: `get_policy_count`, `get_policy`, `get_item_count`, `get_item`, `get_policy_record`, `get_recent_policies`, `get_policies_by_status`, `get_party_policies`

The contract is deliberately larger than a one-method demo. It keeps lifecycle state, evidence records and read endpoints so the UI can show real project state instead of static copy.

## Run Sibyl Locally

```powershell
cd C:\Users\aspronim\Desktop\design-skills
npm run preview:start
npm run preview:project -- 13-sibyl
```

Open http://localhost:8080/13-sibyl/.

## Smoke Transactions

- set_policy_standard: [0x069af89d...c0b6ca](https://explorer-studio.genlayer.com/tx/0x069af89ddf033edf218e5a518b8daf9b018079ec58f59365336bb544bcc0b6ca)
- draft_policy: [0x4de519e4...7ec2d1](https://explorer-studio.genlayer.com/tx/0x4de519e4cefed15d0bddccf61b042bae7274461c2d994c646f1501094f7ec2d1)
- add_obligation: [0x8db895a9...d2ba75](https://explorer-studio.genlayer.com/tx/0x8db895a9b529adfb77212edc88fa8776c800fcab0f451ce40c2a96280ad2ba75)
- add_evidence_docs: [0x79fa6d78...f46686](https://explorer-studio.genlayer.com/tx/0x79fa6d78167aab5d137abc35f7719e94c003048a049e42b41b18196cb9f46686)
- add_evidence_web: [0x094fbe66...b3ec18](https://explorer-studio.genlayer.com/tx/0x094fbe664628e8a57cceffdc0bc6402a011bb245736dc91ee661467ca0b3ec18)
- reserve_item: [0x947abcd4...344841](https://explorer-studio.genlayer.com/tx/0x947abcd4e88b5aa424978c4375d455183d2779d58770fa2e8c19478ba9344841)
- open_review: [0x78114306...2c34a5](https://explorer-studio.genlayer.com/tx/0x78114306d2240936518cf4ee841341f124c3a5d54e71ab49caa9e96c152c34a5)
- review: [0x377c41fb...89420f](https://explorer-studio.genlayer.com/tx/0x377c41fbdcf104252fc5559771ef44dae04e403a9645114f0755e5320289420f)

## Publish Sibyl

```powershell
cd C:\Users\aspronim\Desktop\design-skills
npm run publish:project -- -Project 13-sibyl -Repo https://github.com/aspro45/<repo-name>.git
```

Replace `<repo-name>` with the GitHub repository name before publishing.

## Keys And Boundaries

- Private keys and local vault files are not part of this repository.
- Public addresses, contract source, deployment metadata and frontend code are safe to publish.
- Vercel should receive only this project folder, never the workspace dashboard or vault data.
