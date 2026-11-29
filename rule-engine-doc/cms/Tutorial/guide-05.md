# Create a new DMN from scratch

You do not have to start a decision table from an empty file. Choose the fields of your data classes that the decision reads and fills, and the Designer generates the `.dmn` file. You only write the rules, and map the inputs and results in the Business Rule Task, as with any decision.

> **Walkthrough:** the button next to the title still plays the earlier way, in which the Business Rule Task generated the file.

**Example used on this page: who approves the invoice.** The demo decides the discount of an invoice; now it should also say who has to approve it. Extend the callable `InvoicePricing` of [Use an existing DMN decision] like this:

1. Add a field `approver`, a `String`, to the data class `Invoice`.
2. Create the DMN rule `invoice-approver` from `Invoice.total` and `Invoice.discountPercent`, filling `Invoice.approver`, as this page shows.
3. Add a second **BusinessRuleTask** after the Script **Apply the discount**, select its decision and map it.

Your project has a `.dmn` file already? Select its decision, as the page [Use an existing DMN decision] shows.

New DMN Rule is a command of the VS Code extension in `vscode-designer` of this repository.

---

## Name the rule

Right-click the project, here `rule-engine-demo`, and choose **Axon Ivy › New › DMN Rule**. Enter the name of the rule: `invoice-approver` gives `dmn/invoice-approver.dmn`. The name is the name of the model, and it has to be one of its own:

| Name | What happens |
| --- | --- |
| Empty, with a space, or starting with `-`, `_` or `.` | Refused: only letters, digits, `-`, `_` and `.` are allowed, starting with a letter or a digit. |
| The name of a `.dmn` file in any folder of the project, or of a project it requires, such as `invoice-discount` | Refused, and the message names that file: the Business Rule Task would see only one of the two. |
| A name of its own, such as `invoice-approver` | The file is created, and the panel to choose its fields opens. |

---

## Choose the fields

The panel **Inputs and outputs of invoice-approver** has a list for each side:

| List | Value in the example | Meaning |
| --- | --- | --- |
| Inputs | `Invoice.total`, `Invoice.discountPercent` | The fields the decision reads. Each becomes an input named like its field, and a column of the table. |
| Outputs | `Invoice.approver` | The field the decision fills. It becomes the output column. |

Each row searches the fields of the data classes of the project and of the projects it requires: type a part of the name, the data class, the type or the project. **Add more** adds a row, the bin removes one. A field chosen in one row is not offered in another.

**Create decision table** writes the file. It needs at least one input and one output, and refuses two inputs, or two outputs, with the same name, such as `Invoice.total` and `Order.total`: the names in a DMN have to be unique. **Skip** keeps a table with one input and one output, to rename in the DMN editor.

---

## The generated file

The result is `dmn/invoice-approver.dmn`:

| | total | discountPercent | approver |
| --- | --- | --- | --- |
| 1 | `-` | `-` | `""` |

- One **input** per chosen input field, named exactly like the field: `total`, `discountPercent`.
- One **decision** with a decision table: a column per input, a column per output, and the hit policy FIRST.
- One **placeholder rule** that matches everything and returns a neutral value: `0` for a number, `""` for a text, `false` for a boolean. The model is valid and can be evaluated right away.
- A **diagram layout**, so the file opens cleanly in the DMN editor.

With a single output field the decision is named like that field, here `approver`. With several output fields it is named like the model and returns a structure with one entry per field; it is never named like an input or like one of its outputs, so `discount` with the outputs `discount` and `reason` gets the decision `discountResult`.

### How types are mapped

| Field type | In the DMN | In the table |
| --- | --- | --- |
| String | string | one column |
| Number, Integer, Double, BigDecimal | number | one column |
| Boolean | boolean | one column |
| Date, DateTime, Time, Duration | date, date and time, time, days and time duration | one column |
| Enum | string with the constants as allowed values, and `null` | one column |
| Data class | structure | one column per simple field, for example `invoice.total` |
| List | collection | one column for the whole list |

Field names that are words of the FEEL language, such as `in` or `function`, get an underscore: `function_`.

---

## Map it in the Business Rule Task

Select `invoice-approver › approver` in the dropdown **DMN decision** of the second Business Rule Task. Its groups **Input** and **Output** show one row per input and result, with the type below the name:

| Group | Row | Process data |
| --- | --- | --- |
| Input | total (number) | `in.invoice.total` |
| Input | discountPercent (number) | `in.invoice.discountPercent` |
| Output | approver (string) | `in.invoice.approver` |

A field of another type is marked below its row, for example a `String` field for the number `total`.

---

## Fill in the rules

Open `dmn/invoice-approver.dmn` in a DMN editor and add your rules **above** the placeholder rule. With the hit policy FIRST a rule below it would never be reached.

Any DMN editor that edits files works, for example the Apache KIE DMN editor for VS Code: open the file, select the decision, **Edit**, change the table, save. The editor dialog of `rule-engine-editor` is the same editor, but it stores a version of the application instead of changing the file, see [Edit rules in the Portal].

| | total | discountPercent | approver |
| --- | --- | --- | --- |
| 1 | `> 20000` | `-` | `"Finance director"` |
| 2 | `>= 5000` | `-` | `"Sales manager"` |
| 3 | `-` | `>= 8` | `"Sales manager"` |
| 4 | `-` | `-` | `""` |

How to read and write the conditions is on [What is DMN?]. An empty approver means that nobody has to approve. The sample invoice comes to 9,016.00, so a sales manager approves it.

Save the file and run the process again. The saved file is live with the next evaluation, as [Change rules without deployment] explains. From here on the decision is an existing one, as on the page [Use an existing DMN decision].

---

## See also

- [Use an existing DMN decision]
- [Change rules without deployment]
