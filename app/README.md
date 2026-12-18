# Invoice Review Desk

A protected React/Vite Fabric App and TypeScript Rayfin Functions. It runs three reviewed invoice checks, optionally accepts typed questions, and charts the response time for successful reviewed checks. It calls a published Fabric Data Agent via MCP. It does not create, copy, or modify that agent or its data.

## 1. Prepare a Fabric target

- Use an active capacity and region that support Fabric Apps, Functions, and Data Agent MCP. Microsoft's [MCP prerequisites](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-mcp-server#prerequisites) require a published agent, a paid F2+ or qualifying P1+ capacity, and applicable [tenant AI settings](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-tenant-settings). Check Fabric Apps availability separately.
- Use a workspace where you can create or update the app. Use a separate development workspace or a unique `id` and `name` in `rayfin/rayfin.yml` to avoid updating someone else's app.
- Choose an existing published invoice Data Agent, or create a synthetic demo in Fabric. For a minimal source, open a **new empty Warehouse**, run [`synthetic-invoices.sql`](../examples/synthetic-invoices.sql), and add both tables to a new [Fabric Data Agent](https://learn.microsoft.com/en-us/fabric/data-science/how-to-create-data-agent). Tell the agent to join on `InvoiceNumber`, use `PaymentStatus` and `HoldReason` for holds, compare `DueDate` with the current UTC date for deadlines, and use `MatchStatus` for purchase order exceptions. Publish it. With this seed, `DEMO-1001` is on hold for `OFF_PO_ITEM`, has one off-PO line, and totals `$820.25 USD`. Due dates are relative to the day the seed was run.
- In the published agent's **Settings → Model Context Protocol**, confirm the MCP URL. Use its **workspace ID** and **Data Agent item ID** below. These are not the Fabric App item ID. The Functions build a fixed `api.fabric.microsoft.com` URL from these IDs on the server; neither an arbitrary URL nor a credential is accepted from callers.
- Verify that the builder (local) and the eventual app item owner (deployed) have [permission to query the agent and read its sources](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-sharing). Only share this demo with viewers who are approved for all data the app can return. Viewer sign-in does not delegate the viewer's source permissions.

## 2. Run locally

Install **Node.js 22.13+ (Node 22 LTS)**, npm, and [Azure Functions Core Tools v4](https://learn.microsoft.com/en-us/fabric/apps/functions#prerequisites). Rayfin 2.1.0 is pinned by the npm lockfile, which uses a public Microsoft npm mirror for downloads. Run commands from `app/`:

```powershell
npm ci
npm run typecheck
npm run build
npm run lint
npm test
npm run validate:functions

Copy-Item packages/functions/local.settings.example.json packages/functions/local.settings.json
```

In the ignored `local.settings.json`, fill in `INVOICE_AGENT_WORKSPACE_ID` and `INVOICE_AGENT_ITEM_ID` under `Values`. Leave `INVOICE_DEMO_CUSTOM_QUESTIONS` at `disabled` unless the target data is synthetic and approved for unrestricted demo questions. Use `enabled` to test typed chats. Keep any environment values out of the repository.

Set `FABRIC_TENANT_ID` and `FABRIC_APP_WORKSPACE_ID` in the current PowerShell session to the owning tenant and your development workspace. Then:

```powershell
npx rayfin login --tenant $env:FABRIC_TENANT_ID
npm run dev -- --tenant $env:FABRIC_TENANT_ID --workspace-id $env:FABRIC_APP_WORKSPACE_ID
```

Open the localhost URL printed by Rayfin. Rayfin 2.1 defaults to a Fabric-backed dev provider; it runs the frontend and Functions worker locally but may create or update a Fabric dev app. Use an isolated development app identity/target. This is not an offline Data Agent emulator: local Functions still call the real agent as the builder. `npm test` exercises the UI and a local test MCP server without Fabric credentials. If Core Tools can't start because the preview bundle is missing, verify connectivity to the extension-bundle feed and run `func bundles download` from `packages/functions`. A frontend-only Vite run does not exercise the Functions worker.

## 3. Deploy to Fabric

From `app/`, set `FABRIC_TENANT_ID` and `FABRIC_APP_WORKSPACE_ID` for the intended deployment. Review the prospective target first:

```powershell
npx rayfin login --tenant $env:FABRIC_TENANT_ID
npx rayfin up -n --tenant $env:FABRIC_TENANT_ID --workspace-id $env:FABRIC_APP_WORKSPACE_ID
# Only proceed once the plan names the intended app and workspace.
npx rayfin up --json --tenant $env:FABRIC_TENANT_ID --workspace-id $env:FABRIC_APP_WORKSPACE_ID
```

Follow the [Fabric secret commands](https://learn.microsoft.com/en-us/fabric/apps/manage-function-secrets) only after confirming the successful deploy is the active target. Enter the matching ID at each masked prompt:

```powershell
npx rayfin secret set INVOICE_AGENT_WORKSPACE_ID
npx rayfin secret set INVOICE_AGENT_ITEM_ID
```

Open the printed hosting URL, sign in, and run **Payment holds**. It should return an answer and add a timing bar. If explicitly approved for the full synthetic dataset, also run `npx rayfin secret set INVOICE_DEMO_CUSTOM_QUESTIONS` and enter `enabled`; then ask `What is the total amount on invoice DEMO-1001?` when using the seed. Typed questions do not increment the reviewed check counter. Set that switch to `disabled` to roll it back; cached settings can take a few minutes to refresh. Never commit generated redirect URLs, deployment registries, `.env` files, function settings, build output, or tokens.

Functions are hosted inside Fabric. The [runtime uses the Fabric app item owner's identity](https://learn.microsoft.com/en-us/fabric/apps/functions-connect-external-resources), not a new Azure Functions deployment, managed identity, app registration, or the viewer's Fabric permissions. The same applies to the curated checks. An access error should be diagnosed against the effective runtime caller and the agent's source grants, not by opening app access or sending a token from the browser.

## 4. Optional: provision Azure Fabric capacity with Bicep

**Skip this if you already have a compatible capacity.** This is the Azure management-plane step only. It creates a billable `Microsoft.Fabric/capacities` resource, not a workload, workspace, Data Agent, semantic model, ontology, Entra registration, or standalone Azure hosting stack. The Fabric deployment in step 3 is still required.

From the repository root, install [Azure CLI with Bicep](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/install), then use the following with your own values. The subscription must belong to the owning Entra tenant. Check [region availability](https://learn.microsoft.com/en-us/fabric/admin/region-availability), [quota and capacity prerequisites](https://learn.microsoft.com/en-us/fabric/enterprise/buy-capacity), name availability, and pricing first. Set `AZURE_SUBSCRIPTION_ID`, `FABRIC_TENANT_ID`, `AZURE_RESOURCE_GROUP`, `FABRIC_CAPACITY_REGION`, `FABRIC_CAPACITY_NAME`, and `FABRIC_CAPACITY_ADMIN` in your process environment. `FABRIC_CAPACITY_ADMIN` is an in-tenant user's sign-in name; do not put it in a committed file. `FABRIC_CAPACITY_SKU` is optional and defaults to `F2`.

```powershell
az login --tenant $env:FABRIC_TENANT_ID
az account set --subscription $env:AZURE_SUBSCRIPTION_ID
az provider register --namespace Microsoft.Fabric --wait
# Skip group creation if using an existing group.
az group create --name $env:AZURE_RESOURCE_GROUP --location $env:FABRIC_CAPACITY_REGION
az deployment group what-if --resource-group $env:AZURE_RESOURCE_GROUP `
  --parameters infra/fabric-capacity.bicepparam
# Review scope and estimated cost separately; apply only if approved.
az deployment group create --resource-group $env:AZURE_RESOURCE_GROUP `
  --parameters infra/fabric-capacity.bicepparam
```

Once the capacity is active, assign the intended workspace to it via **Fabric → Workspace settings → License info**, using a workspace admin authorized to assign to the capacity. Confirm workspace capacity, workload availability, and tenant settings, then follow steps 1 and 3. Bicep was compiled locally; the capacity was not provisioned as part of this source release.

The original deployment verified the app-owner MCP path. The portable copy uses separately configured targets; it has not been redeployed against the original workspace.
