# Evaluate a published Fabric Data Agent

[Download the notebook](invoice-data-agent-evaluation.ipynb) to run six ground-truth checks with the [Fabric Data Agent Python SDK evaluation API (preview)](https://learn.microsoft.com/en-us/fabric/data-science/evaluate-data-agent). It evaluates the agent directly, not the Rayfin app or its authentication path. The notebook pins the SDK version used in the original evaluation (`0.1.36a0`).

1. Follow [Prepare a Fabric target](../app/README.md#1-prepare-a-fabric-target) to load both [synthetic Warehouse tables](../examples/synthetic-invoices.sql) and publish an agent that can query them. For another agent, replace the notebook's cases with independently verified answers or read a CSV with `question` and `expected_answer` columns.
2. Import the `.ipynb` into a Fabric workspace on supported capacity. Use a **Python (Jupyter)** notebook and attach a writable **default lakehouse** for evaluation results, separate from the source data. The signed-in identity needs access to the agent and its data sources and permission to write results. Check the [evaluation prerequisites and tenant settings](https://learn.microsoft.com/en-us/fabric/data-science/evaluate-data-agent#prerequisites).
3. Set `data_agent_name` to the published agent's display name. Leave `workspace_name` as `None` if the agent is in the notebook's workspace; otherwise set it to the agent's workspace display name. Run all cells.
4. Review the SDK summary and per-question answers, verdicts, and latencies. Each run writes a fresh `invoice_sdk_eval_*` table and a matching `_steps` table. Keep output and diagnostic tables private if they contain data or internal metadata.

The original notebook workflow ran against the private demo. This public notebook substitutes the repository's synthetic ground truth and ships without tenant IDs, saved results, or credentials. Six questions are a smoke test, not a measure of overall accuracy.
