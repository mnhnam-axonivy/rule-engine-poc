# Run it in production

On your machine the DMN engine runs inside the Designer. In production it runs inside the Axon Ivy Engine of your application, and decides with the rules a business depends on. This page lists what changes on the way there.

The variables are those of [Set up and run your first decision]. They are set per application, in the Engine Cockpit or in the `variables.yaml` of the deployed project.

---

## Deploy the DMN engine with the connector

The DMN engine comes in the `.iar` of `rule-engine`: the Maven build puts its jars into it. Deploy `rule-engine` with your project, and the engine has a DMN engine. There is nothing else to run next to it: no container, no port, no URL, and no network between the connector and the DMN engine that would have to be protected.

The editor dialog, project `rule-engine-editor`, checks and saves through the engine. Deploy it only where rules are changed in the browser: an application that only evaluates rules does not need it. For now anybody who reaches the engine may open its process start `RuleEditor/editRule.ivp`; a permission comes later. In production rule owners use it in the Portal, as on [Edit rules in the Portal].

---

## Keep the versions

The versions are files of the application, in the file area of the Axon Ivy Engine: under its data directory, `Data.Directory` of `ivy.yaml`, a folder `rule-engine` with a folder per model. Back them up with the other data of the engine. In a cluster, the data directory has to be on shared storage, as for every file of an application.

The DMN engine keeps nothing: a restart of the engine loses no rule, and the nodes of a cluster share nothing but the versions in the data directory.

---

## Decide where the versions come from

| `RuleEngine.AutoDeploy` | What happens |
| --- | --- |
| `true` (default) | A project stores its `.dmn` files as versions when it starts and when a file has changed. A version that a rule owner activated is never replaced: the file is stored as a draft beside it. |
| `false` | The projects store nothing. Versions come only through the Portal or `RuleEngine.register` from Java. A model without a version answers `MODEL_NOT_FOUND`. |

Most installations keep `true`: the project brings the first version, the rule owners take over from there.

---

## Size it

The DMN engine compiles the model with every evaluation, on a thread of the Axon Ivy Engine. A small table takes some 15 milliseconds, a table of 1,000 rules about a quarter of a second, on one core. Give the engine the cores your processes need at their busiest, decisions included, or add nodes to the cluster: the DMN engine of each node shares nothing with the others.

---

## Watch it

- The DMN engine is part of the Axon Ivy Engine: watch the engine as you watch it for your other processes. There is no health check of its own.
- `RuleEngine.TimeoutSeconds`, 10 by default, is how long a Business Rule Task waits. A timeout points to an overloaded engine or a very large model.

---

## Checklist

- Every Business Rule Task has an Error Boundary Event, or the project has an Error Start Event for `rule:engine`, as on [Handle errors].
- The `.iar` of `rule-engine` was built by Maven, so it holds the jars of the DMN engine.
- `rule-engine-editor` is deployed only where rules are changed in the browser.
- The data directory of the engine, with the versions in `rule-engine`, is backed up.

---

## See also

- [Handle errors]
- [Several decisions and the Java API]
