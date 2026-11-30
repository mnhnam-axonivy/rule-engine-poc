# Frequently asked questions

Short answers, grouped like the tutorial. Each answer links to the page that explains it in full. The group *When rules change* has a walkthrough of its own: the button next to its heading plays it, one chapter per question.

---

## Setup

### Do I need Java or Maven to try the rule engine?

Maven with a JDK 25, once: `mvn package -pl rule-engine` downloads the DMN engine of Apache KIE into the connector. Then the projects run in the Designer. There is no Docker, no container and no port: the DMN engine runs inside the Axon Ivy Engine. See [Set up and run your first decision].

### The Designer shows errors in `rule-engine`, or a class of `org.kie` is missing. What is wrong?

The connector was not built yet, so the jars of the DMN engine are not in `rule-engine/target/lib/mvn-deps`. Build it with `mvn package -pl rule-engine` and deploy the projects again. The table *If it does not work* on [Set up and run your first decision] lists the usual causes.

### Where are the versions of my rules stored? Are they lost when the engine restarts?

In the files of your Ivy application, in the file area of the Axon Ivy Engine: a folder `rule-engine` with a folder per model, holding the `.dmn` file of each version and `versions.json`. A restart loses nothing; the DMN engine keeps nothing itself, every evaluation brings the file of the version. In the Designer, the files of the application are cleared when it deploys the projects again: the projects store their files again on their next start, but versions saved in the Portal are lost there. In production, back up the data directory of the engine, see [Run it in production].

---

## Mapping and fields

### How does the Business Rule Task know which field to read?

From its mask: the group **Input** has a row for every input of the selected decision, where you choose the process data it reads, and the group **Output** a row for every result, where you choose the field it fills. See [Use an existing DMN decision].

### My field has another name than the input. What do I do?

Nothing special: choose that field in the row of the input, for example `in.customer.tier`. A short calculation fits into the row too; a value that takes several steps is prepared in a Script before the Business Rule Task, as the demo does with the order amount.

### An old Business Rule Task has no mapping. Does it still run?

Yes. An element that maps nothing of its decision finds its fields by name, as before the mask had a mapping, and the Runtime Log says so. Map its inputs and results to end that.

### How do I create a new DMN file?

Right-click the project, **Axon Ivy › New › DMN Rule**, with the VS Code extension in `vscode-designer` of this repository: name it, choose the fields of your data classes it reads and fills, and the decision table is generated. See [Create a new DMN from scratch].

---

## When rules change

### Do I have to change the process when a rule changes?

No. The process refers to the decision by its name, not to its rules. Change a rule in the `.dmn` file and save it: the next evaluation stores the changed file as a new version and uses it. A rule owner can also change the rule in the Portal, without a Designer.

| What changes | Does the process change? |
| --- | --- |
| A condition or a result of a rule, a new rule | No |
| A new input | Not if the process data has a field with its name, set before the element |
| An input or a result gets another name | Only if the process data has no field with the new name |

### A rule owner added an input in the Portal. Does the process need a change?

Not if the process data has a field with the name of the new input. The Business Rule Task sends the inputs that the answering version needs, also those that the `.dmn` file of the project does not have. In the demo the version from the Portal reads `customer` for a key account discount, and the element finds it in `in.invoice.customer`.

Without such a field the element throws `rule:engine:mapping`. Then add a field with the name of the input and set it before the Business Rule Task. The whole story is on the page [Edit rules in the Portal].

### I changed the .dmn file, but the old result comes back. Why?

A rule owner has activated a version, in the Portal or through the Java API. Such a version stays active: a project never replaces it. Your changed file is stored too, but as a draft beside it.

To make your file live, activate its version on purpose: the Portal offers it in the row of the rule, or use `RuleEngine.activate`. The rule is explained on the page [Edit rules in the Portal], under *Who has the last word*.

### How do I go back to the version before?

In the Portal: **Admin Settings › Rule Management**, **Show versions** of the model, then **Roll back**. The version before is active again, and the next evaluation uses it. Any other version of the list can be activated the same way. In Java: `RuleEngine.rollback("invoice-discount", "rule.approver")`.

### What happens when the DMN engine answers too late?

The DMN engine runs inside the Axon Ivy Engine, so it is never out of reach; it can only take too long, for example with a very large model on a busy engine. After `RuleEngine.TimeoutSeconds` the element gives up and throws `rule:engine:timeout`. Catch it with an Error Boundary Event on the element: the error code `rule:engine` catches every error of the rule engine. The demo then takes the path *not priced*, and its page shows the error. More on the page [Handle errors].

---

## Errors

### Which error code do I catch?

`rule:engine` on an Error Boundary Event catches every error of the Business Rule Task. Catch a longer code, such as `rule:engine:timeout`, on a second boundary event to treat it differently. The codes are listed on [Handle errors].

### What is the difference between `rule:engine:dmn` and `rule:engine:mapping`?

`rule:engine:dmn` comes from the rules: the call was refused, for example an unknown model, an invalid file or a failed evaluation. `rule:engine:mapping` comes from the element: it does not fit the decision, for example no decision selected or an input without a field. Retrying helps with neither; fix the model, the data or the process.

### Why did my process stop at the Business Rule Task?

The error was not caught: there is no Error Boundary Event with a fitting code on the element, and no Error Start Event for it in the project. Add one, as the demo process does.
