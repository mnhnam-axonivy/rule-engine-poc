# Set up and run your first decision

This page gets you from nothing to your first decision: build the connector, which brings the DMN engine along, check its settings, let the rules decide the discount of the demo invoice and look at what was stored. It takes about ten minutes.

> **Walkthrough:** the button next to the title plays steps 3 and 4 in a simulated Designer, and a DMN engine that answers too late. Steps 1 and 2 happen on your own machine.

---

## Prerequisites

| You need | Why | Check |
| --- | --- | --- |
| Axon Ivy Designer 14.0.1 or newer | The projects are built for Axon Ivy 14. | You are reading this page in it. |
| Maven with a JDK 25 | Once, to build the connector: Maven downloads the DMN engine and puts it into the project. | `mvn -v` names Java 25. |

Optional, but recommended once you write your own rules: the [Apache KIE DMN editor for VS Code](https://marketplace.visualstudio.com/items?itemName=kie-group.vscode-extension-kogito-bundle). It shows a `.dmn` file as decision tables and a diagram instead of XML.

There is nothing else to install or start: no Docker, no container, no port. The DMN engine of Apache KIE is a library of the connector and runs inside the Axon Ivy Engine, see [How the rule engine works].

---

## Step 1: Build the connector

In the folder of this repository, build the project `rule-engine` once:

```bash
mvn package -pl rule-engine
```

Maven downloads the DMN engine of Apache KIE 10.2.0, `kie-dmn-core` and `kie-dmn-validation` with the libraries they need, about 27 MB of jars, into `rule-engine/target/lib/mvn-deps`. The Designer finds them there. The first build takes a while: Maven downloads everything the build needs.

Then deploy the projects again in the Designer, with **Deploy all Projects** of the Axon Ivy extension, so that `rule-engine` runs with its jars.

The DMN engine holds **none** of your rules: every call brings the `.dmn` file it is about, as you will see in step 3.

> The connector holds the DMN engine, not your rules. The versions of the models are files of your Ivy application. On a server, the `.iar` of `rule-engine` brings the jars along: there is nothing to build or start there.

---

## Step 2: Check the settings

The connector reads its settings from the variables of your application. The defaults fit this tutorial, so there is nothing to change.

```yaml
Variables:
  RuleEngine:
    # Seconds to wait for a decision
    TimeoutSeconds: "10"
    # Store the .dmn files of the project as versions
    AutoDeploy: "true"
```

| Variable | Meaning |
| --- | --- |
| `RuleEngine.TimeoutSeconds` | How long a Business Rule Task waits for the result. |
| `RuleEngine.AutoDeploy` | `true`: a project stores its `.dmn` files as versions itself. |

There is no URL to set: the connector calls the DMN engine inside the Axon Ivy Engine, as a Java object.

To change a value, set it in `config/variables.yaml` of your own project, or in the Engine Cockpit for a deployed application.

---

## Step 3: Run your first decision

1. In the Designer, open the list of process starts.
2. Start **Rule Engine Demo: invoice discount** (`InvoicePricingDemo/start.ivp`).
3. A page opens with an invoice of five lines for the customer Bluebird Architects, tier **Silver**, already decided:

| | |
| --- | --- |
| Order amount | 9,200.00 |
| Discount | 2 %, "Silver customer" |
| Total | CHF 9,016.00 |

Below it, the page shows the table `discount` of [What is DMN?], with rule 6 marked: the rule that decided. In the **Runtime Log** you find this line:

```text
Invoice INV-2026-0042: 2% (Silver customer), total 9016.00
```

That is all it takes. Here is what happened:

1. The page called the callable sub process `InvoicePricing` with the invoice. A Script worked out the amount of each line and their sum, `orderAmount`.
2. The Business Rule Task found no version of the model `invoice-discount` yet. The DMN engine checked `dmn/invoice-discount.dmn` of the project, and the connector stored it as **version 1**, in the files of the application.
3. The element sent the file of version 1 and the two inputs of the decision, `customerTier` and `orderAmount`, to the DMN engine, and got back its two outputs. Rule 6 decided.
4. The outputs were written to the fields with their names, `in.invoice.discountPercent` and `in.invoice.discountReason`. A last Script applied the discount. The page shows the result, and the version that decided.

Now change the invoice and click **Apply rules**: tier **Gold**, then **5** laptops instead of 4, for an order of 10,400. Every Apply asks the DMN engine again.

How the element is configured, and how it finds its inputs, is on the page [Use an existing DMN decision].

---

## Step 4: Look at the versions and the DMN engine

The versions are files of the application, in the file area of the engine, the folder where IvyScript `File` writes too. The model `invoice-discount` has a folder `rule-engine/invoice-discount` there, with the DMN file of each version, `1.dmn`, and `versions.json`, which describes them:

```json
{ "model" : "invoice-discount",
  "versions" : [ { "version" : 1, "status" : "ACTIVE", "source" : "PROJECT",
                   "author" : "<application> v1",
                   "description" : "Deployed with project rule-engine-demo 14.0.1-SNAPSHOT", ... } ] }
```

The DMN engine has no API of its own: it is a library of the connector. To evaluate a version without a process, use the Java API of the connector, for example in a Script:

```java
EvaluateResponse response = RuleEngine.evaluate("invoice-discount", 1, "discount",
    Map.of("customerTier", "Gold", "orderAmount", 12000));
```

Version 1 answers 8 percent, "Gold, order of 10,000 or more". The connector hands the file of the version and the inputs to the DMN engine, as for every Business Rule Task. More on [Several decisions and the Java API].

Or look at the rules in the browser, with the DMN editor dialog of the project `rule-engine-editor`: its process start `RuleEditor/editRule.ivp` with the name of the model. In the Designer that is `http://localhost:8080/~Developer-<workspace>/Developer-<workspace>/pro/rule-engine-editor/023F72FE11C582F1/editRule.ivp?model=invoice-discount`, with the name of your workspace. It shows version 1 as diagram and decision table; **Close** leaves it without a change.

---

## If it does not work

| What you see | Cause | What to do |
| --- | --- | --- |
| `mvn` fails with "release version 25 not supported" | Maven runs with an older JDK. | Set `JAVA_HOME` to a JDK 25. `mvn -v` shows the Java that Maven uses. |
| The Designer shows errors in `rule-engine`, or the Runtime Log names a class of `org.kie` it cannot find | The connector was not built yet: `rule-engine/target/lib/mvn-deps` is missing or empty. | Run step 1, then **Deploy all Projects**. |
| The page says `rule:engine:timeout` | The DMN engine did not answer within `RuleEngine.TimeoutSeconds`. A decision of the demo takes milliseconds, so the Axon Ivy Engine was very busy. | Click **Apply rules** again. With a very large model of your own, raise `RuleEngine.TimeoutSeconds`. |

The callable of the demo catches the errors of the rule engine, ends at **not priced** and returns the error, which the page shows in red. How a process reacts to them is the topic of [Handle errors].

---

## What comes next

- [Use an existing DMN decision]: use the Business Rule Task in your own process.
- [Create a new DMN from scratch]: generate the decision table from fields of your data classes.
