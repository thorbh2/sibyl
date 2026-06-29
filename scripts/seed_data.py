"""Seed SIBYL with real on-chain data on studionet (two accounts, AI settle)."""
from pathlib import Path

from gltest_cli.config.general import get_general_config
from gltest_cli.config.user import load_user_config
from gltest import get_contract_factory, get_default_account, get_gl_client, create_account

ROOT = Path(__file__).resolve().parents[1]
ADDR = "0x22dfcB7F697f602DDfd6Cd151C7A6f5F20AB753C"
GEN = 10 ** 18
URL = "https://example.com"

cfg = load_user_config(str(ROOT / "gltest.config.yaml"))
get_general_config().user_config = cfg

factory = get_contract_factory(contract_file_path=str(ROOT / "contracts" / "sibyl.py"))
holder = get_default_account()
c = factory.build_contract(ADDR, account=holder)

POLICIES = [
    ("Reference-page availability cover",
     "The page states that the domain is for use in illustrative examples in documents",
     1 * GEN, 5 * GEN),  # condition example.com satisfies -> PAID
    ("Promo-launch cover",
     "The page is advertising a live 50 percent discount sale right now",
     1 * GEN, 5 * GEN),  # condition example.com does NOT satisfy -> CLOSED
]


def main():
    if c.get_policy_count().call() == 0:
        for (desc, cond, premium, payout) in POLICIES:
            c.open_policy(args=[desc, URL, cond, payout]).transact(value=premium)
            print("opened:", desc)
    else:
        print("policies present:", c.get_policy_count().call())

    # second account = insurer, funded from faucet
    insurer = create_account()
    try:
        get_gl_client().fund_account(insurer.address, 40 * GEN)
        print("funded insurer", insurer.address)
    except Exception as e:
        print("fund insurer:", e)
    c_ins = factory.build_contract(ADDR, account=insurer)

    for pid in (0, 1):
        p = c.get_policy(args=[pid]).call()
        if int(p["status"]) == 0:  # OPEN
            try:
                c_ins.underwrite(args=[pid]).transact(value=int(p["payout"]))
                print("underwrote", pid)
            except Exception as e:
                print("underwrite", pid, "->", e)

    for pid in (0, 1):
        p = c.get_policy(args=[pid]).call()
        if int(p["status"]) == 1:  # ACTIVE
            print("settling", pid, "(AI)...")
            try:
                c.settle(args=[pid]).transact()
            except Exception as e:
                print("settle", pid, "->", e)

    for pid in (0, 1):
        p = c.get_policy(args=[pid]).call()
        print(pid, ["OPEN", "ACTIVE", "PAID", "CLOSED", "CANCELLED"][int(p["status"])],
              "|", (p["rationale"] or "")[:80])


if __name__ == "__main__":
    main()
