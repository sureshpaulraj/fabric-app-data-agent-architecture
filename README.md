# Fabric App + Data Agent architecture

This reference shows how a Microsoft Fabric App built with Rayfin can ask questions of a published Fabric Data Agent. It includes a portable invoice-review sample, the architecture diagrams, and optional Bicep for a new Fabric capacity. No credentials, original dataset, or live deployment settings are included.

**The verified path is Rayfin Function → Fabric Data Agent MCP.** The app runs on Fabric without separately provisioning Azure Functions, App Service, Azure OpenAI, Foundry, or a new Entra app registration. Fabric SSO determines who can use the app. The Function calls Fabric as the **Fabric app item's owner**, so the viewer's source-level permissions do not determine what the app returns.

## Diagrams

| View | What it shows | Editable source |
| --- | --- | --- |
| [End-to-end architecture](diagrams/01-end-to-end.png) | Viewer, Fabric SSO, protected app, Functions, published agent, and source lineage | [Excalidraw](diagrams/01-end-to-end.excalidraw) |
| [Component diagram](diagrams/02-components.png) | Frontend, typed Rayfin client, Function handlers, policy, and MCP adapter | [Excalidraw](diagrams/02-components.excalidraw) |
| [Data flow](diagrams/03-data-flow.png) | Question validation, typed-question opt-in, server-only token, answer and latency | [Excalidraw](diagrams/03-data-flow.excalidraw) |
| [Authentication and authorization sequence](diagrams/04-auth-sequences.png) | App-owner calls, native delegation, custom Entra OBO, and direct MCP with a user or service principal | [Excalidraw](diagrams/04-auth-sequences.excalidraw) |

![End-to-end architecture: viewer signs in to the protected Fabric App, and a Rayfin Function queries the published Data Agent as the app owner](diagrams/01-end-to-end.png)

Each view has a PNG for reading and a matching `.excalidraw` file for editing.

## Run and deploy the sample

See the [app runbook](app/README.md) for a local development run, a Fabric deployment on an existing capacity, and optional Azure capacity provisioning with [Bicep](infra/fabric-capacity.bicep). The [synthetic Warehouse seed](examples/synthetic-invoices.sql) is optional. The diagrams show the original ontology-backed demo; the portable app can ask any compatible published agent, including one backed by the two example Warehouse tables.

To check the agent's answers independently of the app, use the [Fabric Data Agent SDK evaluation notebook](evaluation/README.md) with six questions backed by that synthetic seed.

## Choose the identity before choosing the integration

| Integration | Effective identity | Status and requirements |
| --- | --- | --- |
| **Rayfin Function → Data Agent MCP** | Fabric app item owner in deployment; builder account in the local Functions host | Verified in a signed-in deployed app. Requires owner access to the agent and its sources. App access is a separate check. |
| **Native Rayfin semantic-model connector** | Signed-in viewer | Supported for DAX, not Data Agent Q&A. Requires viewer Read and Build permissions and the Semantic Model Execute Queries REST API tenant setting. |
| **Experimental Rayfin Data Agent connector** | Intended to use the signed-in viewer | Not available in the tested environment. Its authenticated discovery call returned upstream `404 FEATURE_NOT_ENABLED`; the SDK surfaced `DATA_AGENT_NOT_FOUND`. This was a feature-gate response, not evidence of an incorrect endpoint or a failed viewer sign-in. |
| **Custom Entra on-behalf-of (OBO) API → MCP** | Signed-in viewer via an audience-correct delegated Fabric token | Design option, not validated in this deployment. Requires a confidential middle-tier API, Entra registration and credential, delegated Fabric consent, and target-tenant testing. A Rayfin session or an ID token is not an OBO assertion. Rayfin's external Entra token exchange signs the viewer **into the app**; it does not delegate the Function's outbound call. |
| **Direct MCP client** | Interactive user's Fabric identity | Verified separately with a developer's user token. Each caller needs access to the published agent and the data it queries. The Fabric UI is another way to ask as the viewer, outside the app. |
| **Direct MCP with client credentials** | Entra service principal, not the viewer | Documented preview; not tested in this deployment. Requires the **Service principals can use Fabric APIs** tenant setting, app registration, a credential, and workspace/agent and source grants. Microsoft documents that managed identities are not supported for Data Agent authentication. |

The published agent's MCP endpoint uses streamable HTTP and accepts a Fabric bearer token on each request. Request `https://api.fabric.microsoft.com/.default` for MCP. The connection initializes, discovers the agent's tool, then sends one question. The Fabric OpenAI Responses client is a separate documented runtime option, not used here; validate its identity and token audience independently. The Data Agent Python SDK's management APIs are separate from asking questions.

For the invoice ontology, the effective caller needs Read on the ontology and its underlying semantic model. Applicable row- and column-level security follow that caller's permissions. **Use owner mode only when every approved viewer may see the data the app can return.** For viewer-specific security, validate a delegated path with viewers who have different effective permissions; don't fall back to the owner on a delegation error.

## References

- [Fabric Apps authentication](https://learn.microsoft.com/en-us/fabric/apps/authentication) and [app sharing](https://learn.microsoft.com/en-us/fabric/apps/share-app)
- [Functions application authentication](https://learn.microsoft.com/en-us/fabric/apps/functions-connect-external-resources) and [Fabric connector catalog](https://learn.microsoft.com/en-us/fabric/apps/connectors)
- [Native semantic-model connector](https://learn.microsoft.com/en-us/fabric/apps/data-apps-template)
- [Data Agent MCP and capacity requirements](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-mcp-server), [tenant settings](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-tenant-settings), and [source permissions](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-sharing)
- [Entra OBO](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow), [service principal preview](https://learn.microsoft.com/en-us/fabric/data-science/data-agent-service-principal), and [Data Agent SDK / Responses client](https://learn.microsoft.com/en-us/fabric/data-science/fabric-data-agent-sdk)
- [Public Rayfin connector issue](https://github.com/microsoft/rayfin/issues/110)
