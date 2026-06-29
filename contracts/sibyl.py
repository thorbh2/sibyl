# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
"""
SIBYL - Parametric Auto-Settling Insurance
==========================================
A holder writes a policy in plain English: a real-world trigger condition and a
public URL where the truth of that condition can be read. They pay a premium and
name the payout they want. An insurer underwrites the policy by staking that
payout; the premium is theirs immediately. Later, anyone can settle the policy:
the contract reads the cited source and a validator set agrees (Equivalence
Principle) whether the trigger condition is true. If it is, the payout goes to
the holder. If not, the staked payout returns to the insurer. No claims
adjuster, no paperwork - the source decides.

Policy status:
    OPEN(0)      -> premium paid, awaiting an underwriter
    ACTIVE(1)    -> underwritten, payout locked, awaiting settlement
    PAID(2)      -> trigger was true, holder received the payout
    CLOSED(3)    -> trigger was false, insurer kept the payout
    CANCELLED(4) -> holder cancelled before underwriting, premium refunded
"""

from genlayer import *
from dataclasses import dataclass
import json
import typing


S_OPEN = 0
S_ACTIVE = 1
S_PAID = 2
S_CLOSED = 3
S_CANCELLED = 4


@allow_storage
@dataclass
class Policy:
    holder: Address
    insurer: Address
    description: str
    trigger_url: str
    trigger_condition: str
    premium: u256
    payout: u256
    status: u8
    rationale: str


class Sibyl(gl.Contract):
    policies: DynArray[Policy]

    def __init__(self) -> None:
        pass

    @gl.public.write.payable
    def open_policy(self, description: str, trigger_url: str, trigger_condition: str, payout: int) -> int:
        if len(description.strip()) == 0:
            raise gl.vm.UserError("a description is required")
        if len(trigger_url.strip()) == 0:
            raise gl.vm.UserError("a trigger source URL is required")
        if len(trigger_condition.strip()) == 0:
            raise gl.vm.UserError("a trigger condition is required")
        if payout <= 0:
            raise gl.vm.UserError("payout must be positive")
        premium = gl.message.value
        if premium == u256(0):
            raise gl.vm.UserError("pay a premium to open a policy")
        p = self.policies.append_new_get()
        p.holder = gl.message.sender_address
        p.insurer = Address(bytes(20))
        p.description = description
        p.trigger_url = trigger_url
        p.trigger_condition = trigger_condition
        p.premium = premium
        p.payout = u256(payout)
        p.status = u8(S_OPEN)
        p.rationale = ""
        return len(self.policies) - 1

    @gl.public.write.payable
    def underwrite(self, policy_id: int) -> None:
        """Insurer stakes the payout and immediately earns the premium."""
        p = self._get(policy_id)
        if p.status != S_OPEN:
            raise gl.vm.UserError("policy is not open to underwrite")
        if gl.message.sender_address == p.holder:
            raise gl.vm.UserError("you cannot underwrite your own policy")
        if gl.message.value != p.payout:
            raise gl.vm.UserError("you must stake exactly the payout")
        p.insurer = gl.message.sender_address
        p.status = u8(S_ACTIVE)
        # premium goes to the insurer now
        self._pay(p.insurer, p.premium)

    @gl.public.write
    def settle(self, policy_id: int) -> None:
        """Read the cited source; validators agree whether the trigger is true."""
        p = self._get(policy_id)
        if p.status != S_ACTIVE:
            raise gl.vm.UserError("policy is not active")

        url = p.trigger_url
        condition = p.trigger_condition

        def leader_fn() -> str:
            page = ""
            try:
                page = gl.nondet.web.get(url).body.decode("utf-8")[:6000]
            except Exception:
                page = "(source page unreachable)"
            prompt = (
                f"Insurance trigger condition: {condition}\n\n"
                f"Source page content:\n{page}\n\n"
                "Judge strictly on what the source page actually shows. Is the "
                "trigger condition TRUE right now? Reply with ONLY JSON: "
                '{"triggered": true} if the condition is met, '
                '{"triggered": false} if it is not, plus a short "reason".'
            )
            return gl.nondet.exec_prompt(prompt)

        def validator_fn(leader_res) -> bool:
            if not isinstance(leader_res, gl.vm.Return):
                return False
            return self._decision_of(leader_res.calldata)[0] == self._decision_of(leader_fn())[0]

        result = gl.vm.run_nondet_unsafe(leader_fn, validator_fn)
        triggered, reason = self._decision_of(result)
        p.rationale = reason[:300]
        if triggered:
            p.status = u8(S_PAID)
            self._pay(p.holder, p.payout)
        else:
            p.status = u8(S_CLOSED)
            self._pay(p.insurer, p.payout)

    @gl.public.write
    def cancel(self, policy_id: int) -> None:
        p = self._get(policy_id)
        if p.status != S_OPEN:
            raise gl.vm.UserError("only an open policy can be cancelled")
        if gl.message.sender_address != p.holder:
            raise gl.vm.UserError("only the holder can cancel")
        p.status = u8(S_CANCELLED)
        self._pay(p.holder, p.premium)

    # ------------------------------------------------------------------ views
    @gl.public.view
    def get_policy_count(self) -> int:
        return len(self.policies)

    @gl.public.view
    def get_policy(self, policy_id: int) -> dict:
        p = self._get(policy_id)
        return {
            "holder": p.holder.as_hex,
            "insurer": p.insurer.as_hex,
            "description": p.description,
            "trigger_url": p.trigger_url,
            "trigger_condition": p.trigger_condition,
            "premium": str(p.premium),
            "payout": str(p.payout),
            "status": int(p.status),
            "rationale": p.rationale,
        }

    # -------------------------------------------------------------- internals
    def _get(self, policy_id: int) -> Policy:
        if policy_id < 0 or policy_id >= len(self.policies):
            raise gl.vm.UserError("no such policy")
        return self.policies[policy_id]

    def _decision_of(self, result: typing.Any) -> tuple:
        data = result
        if isinstance(data, str):
            data = self._extract_json(data)
        if not isinstance(data, dict):
            return (False, "")
        raw = data.get("triggered", None)
        reason = str(data.get("reason", ""))
        if isinstance(raw, bool):
            return (raw, reason)
        if isinstance(raw, str):
            return (raw.strip().lower() == "true", reason)
        return (False, reason)

    def _extract_json(self, text: str) -> typing.Any:
        try:
            return json.loads(text)
        except (ValueError, TypeError):
            pass
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            try:
                return json.loads(text[start:end + 1])
            except (ValueError, TypeError):
                return None
        return None

    def _pay(self, recipient: Address, amount: u256) -> None:
        if amount == u256(0):
            return
        _Payee(recipient).emit_transfer(value=amount)


@gl.evm.contract_interface
class _Payee:
    class View:
        pass

    class Write:
        pass
