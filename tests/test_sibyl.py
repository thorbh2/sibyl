"""Tests for SIBYL (direct runner). AI settle() validated live on studionet."""
from pathlib import Path

CONTRACT = str(Path(__file__).resolve().parents[1] / "contracts" / "sibyl.py")
GEN = 10 ** 18

S_OPEN = 0; S_ACTIVE = 1; S_PAID = 2; S_CLOSED = 3; S_CANCELLED = 4


def _open(s, vm, who, desc="Flight delay cover", url="https://example.com",
          cond="The flight was delayed over 2 hours", premium=1, payout=5):
    vm.sender = who
    vm.value = premium * GEN
    pid = s.open_policy(desc, url, cond, payout * GEN)
    vm.value = 0
    return pid


def test_open_policy(deploy, direct_vm, direct_alice):
    s = deploy(CONTRACT)
    pid = _open(s, direct_vm, direct_alice)
    assert pid == 0
    p = s.get_policy(0)
    assert p["status"] == S_OPEN
    assert int(p["premium"]) == 1 * GEN
    assert int(p["payout"]) == 5 * GEN


def test_open_requires_premium(deploy, direct_vm, direct_alice):
    s = deploy(CONTRACT)
    direct_vm.sender = direct_alice
    direct_vm.value = 0
    with direct_vm.expect_revert("pay a premium"):
        s.open_policy("d", "https://x.com", "c", 5 * GEN)


def test_open_requires_payout(deploy, direct_vm, direct_alice):
    s = deploy(CONTRACT)
    direct_vm.sender = direct_alice
    direct_vm.value = GEN
    with direct_vm.expect_revert("payout must be positive"):
        s.open_policy("d", "https://x.com", "c", 0)
    direct_vm.value = 0


def test_underwrite(deploy, direct_vm, direct_alice, direct_bob):
    s = deploy(CONTRACT)
    _open(s, direct_vm, direct_alice)
    direct_vm.sender = direct_bob
    direct_vm.value = 5 * GEN
    s.underwrite(0)
    direct_vm.value = 0
    p = s.get_policy(0)
    assert p["status"] == S_ACTIVE
    assert p["insurer"] != "0x0000000000000000000000000000000000000000"


def test_cannot_underwrite_own(deploy, direct_vm, direct_alice):
    s = deploy(CONTRACT)
    _open(s, direct_vm, direct_alice)
    direct_vm.sender = direct_alice
    direct_vm.value = 5 * GEN
    with direct_vm.expect_revert("cannot underwrite your own"):
        s.underwrite(0)
    direct_vm.value = 0


def test_underwrite_must_match_payout(deploy, direct_vm, direct_alice, direct_bob):
    s = deploy(CONTRACT)
    _open(s, direct_vm, direct_alice)
    direct_vm.sender = direct_bob
    direct_vm.value = 3 * GEN
    with direct_vm.expect_revert("stake exactly the payout"):
        s.underwrite(0)
    direct_vm.value = 0


def test_cancel_open(deploy, direct_vm, direct_alice):
    s = deploy(CONTRACT)
    _open(s, direct_vm, direct_alice)
    direct_vm.sender = direct_alice
    s.cancel(0)
    assert s.get_policy(0)["status"] == S_CANCELLED


def test_only_holder_cancels(deploy, direct_vm, direct_alice, direct_bob):
    s = deploy(CONTRACT)
    _open(s, direct_vm, direct_alice)
    direct_vm.sender = direct_bob
    with direct_vm.expect_revert("only the holder can cancel"):
        s.cancel(0)


def test_cannot_cancel_active(deploy, direct_vm, direct_alice, direct_bob):
    s = deploy(CONTRACT)
    _open(s, direct_vm, direct_alice)
    direct_vm.sender = direct_bob
    direct_vm.value = 5 * GEN
    s.underwrite(0)
    direct_vm.value = 0
    direct_vm.sender = direct_alice
    with direct_vm.expect_revert("only an open policy"):
        s.cancel(0)


def test_settle_requires_active(deploy, direct_vm, direct_alice):
    s = deploy(CONTRACT)
    _open(s, direct_vm, direct_alice)
    direct_vm.sender = direct_alice
    with direct_vm.expect_revert("policy is not active"):
        s.settle(0)


def test_multiple_policies(deploy, direct_vm, direct_alice):
    s = deploy(CONTRACT)
    _open(s, direct_vm, direct_alice, desc="Policy A")
    _open(s, direct_vm, direct_alice, desc="Policy B")
    assert s.get_policy_count() == 2
    assert s.get_policy(1)["description"] == "Policy B"
