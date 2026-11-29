# Use an existing DMN decision

The **Business Rule Task** is the process element that evaluates a DMN decision with your process data. When your project already has a `.dmn` file, you select one of its decisions and map its inputs and results: each input reads the process data you choose, each result fills the field you choose.

> **Walkthrough:** the button next to the title still plays the earlier mask, in which inputs and results were found by name.

**Example used on this page: the invoice discount of the demo.** The process is the callable sub process `InvoicePricing`, start `price(Invoice)`, the one the page of [Set up and run your first decision] calls with **Apply rules**. Its process data has the field `invoice`, an `Invoice` with `customer`, `customerTier`, the list `lines`, and the fields the process fills: `orderAmount`, `discountPercent`, `discountReason`, `discountAmount` and `total`. Beside it are `errorCode` and `errorMessage`. The rules are `dmn/invoice-discount.dmn` from [What is DMN?].

The process has three steps:

| Element | What it does |
| --- | --- |
| **Sum the lines** | A Script that works out the amount of each line and their sum, `in.invoice.orderAmount`. The invoice itself comes from the page; in your own process the values come from a form, a service or a Script. |
| **Business Rule Task invoice-discount** | Sends the inputs of the decision to the DMN engine and writes its outputs back to the process data. |
| **Apply the discount** | A Script that works out the discount amount and the total, and writes a line to the Runtime Log. |

Your project has no `.dmn` file yet? Start on the page [Create a new DMN from scratch].

---

## Which fields do I have to fill in?

Open the Business Rule Task and go to the tab **Configuration**:

| Group | Field | What it is for |
| --- | --- | --- |
| Decision | DMN decision | The decision to evaluate. |
| Input | One row per input the decision needs | The process data the input reads: a field, or a calculation. |
| Output | One row per result | The field the result fills. |

The dropdown **DMN decision** lists every `.dmn` file of the project and of the projects it requires. The name of a model is the name of its file without `.dmn`. Each entry says what its decision needs and gives, with the types:

| Entry | Meaning |
| --- | --- |
| `invoice-discount › discount` | The decision `discount`: `in: customerTier (string), orderAmount (number)`, `out: discountPercent (number), discountReason (string)`. The demo selects this one. |
| `<model> › all decisions` | Every decision of a model at once. Only for a model with several decisions, see [Several decisions and the Java API]. |

The groups **Input** and **Output** show the rows of the decision you selected: its name, its type below it, and a script field. The demo maps them like this:

| Group | Row | Process data |
| --- | --- | --- |
| Input | customerTier (string) | `in.invoice.customerTier` |
| Input | orderAmount (number) | `in.invoice.orderAmount` |
| Output | discountPercent (number) | `in.invoice.discountPercent` |
| Output | discountReason (string) | `in.invoice.discountReason` |

---

## How are inputs and results mapped?

The model never sees the process data; it only gets the values the element sends.

```text
the decision "discount" needs:   customerTier  orderAmount

Input   customerTier  ◄── in.invoice.customerTier
Input   orderAmount   ◄── in.invoice.orderAmount        set by the Script before

sent to the model:   { "customerTier": "Silver", "orderAmount": 9200.00 }

Output  discountPercent  ──► in.invoice.discountPercent
Output  discountReason   ──► in.invoice.discountReason
```

1. **The rows come from the model.** The `.dmn` file of the project says which inputs a decision needs and which results it gives. The mask shows the rows of the first selected decision.
2. **An input reads a field or a calculation.** `in.invoice.orderAmount` reads that field; `in.invoice.lines.size()` is evaluated by IvyScript. A field that is not set, or whose parent object is not set, is sent as `null`.
3. **Every input needs process data.** An input without it stops the element with `rule:engine:mapping`, and the model is not evaluated. See *What happens when an input has no process data?* below.
4. **A result fills a field.** A decision with several output columns, like `discount`, gives one row per column; a decision with one output gives one row. The row needs a field, not a calculation. A result without a field is not written, and the Runtime Log says so when no result of the decision is written.
5. **The types have to fit.** The mask marks a field whose type does not fit the input or result below its row, for example a number field for a text input. At run time such an input stops the element with `rule:engine:mapping`.

An element saved before the mask had a mapping maps nothing: it still finds its fields by name, as it did then, and the Runtime Log says so. Map its inputs and results to end that.

The values are sent as JSON. This version maps texts, numbers and truth values:

| Process data | DMN | Example |
| --- | --- | --- |
| String | string | `"Silver"` |
| Number, Integer, Long, Double, Float, BigDecimal | number | `9200.00` |
| Boolean | boolean | `false` |

Every other type is refused: a date, a time, a duration, an enum, a data class, a list. Process data of such a type stops the element with `rule:engine:mapping`, and the message names the field. Every input and result of a model declares one of the three types. A model with another type, with no type or with the type `Any` is not stored at all: its decision says *not supported* in the mask, and the element stops with `rule:engine:dmn`.

---

## What is sent when a field is empty?

`null`. The model still gets the input, without a value. A condition such as `"Silver"` or `>= 10000` does not match `null`; only `-` does.

In the demo: an invoice without a customer tier is sent with `"customerTier": null`. No rule for a tier matches, the last rule has `-` for the tier and decides: no discount. If no rule of a table matches at all, its result is `null`, and the field of the result is cleared.

A type with **allowed values** takes `null` only if it lists it. A model that lists `"Standard", "Silver", "Gold", "Platinum"` as the allowed values of `customerTier` refuses an invoice without a tier with `rule:engine:dmn`: *the value 'null' of 'customerTier' is not allowed by the declared type*. The tier of the demo is a plain text.

---

## What happens when an input has no process data?

The element throws `rule:engine:mapping`, and the model is not evaluated. The message names the input and the element:

```text
No process data for the input(s) [creditLimit] of the decision 'discount' in model 'invoice-discount'. Choose the
process data of each input in the section Input of the Business Rule Task 'Business Rule Task invoice-discount',
e.g. in.order.amount.
```

Choose the process data in the row of the input. Catch the error like any other error of the element, see [Handle errors].

---

## How do I prepare a value for the decision?

In the row of the input, or in a Script before the Business Rule Task. A short calculation fits into the row, such as `in.invoice.total * 0.9`. Anything longer goes into a Script: the element reads the process data when the token arrives, so whatever a Script sets there is what the decision gets. The demo does it with the order amount: the rules ask for it, the page only has the lines.

```java
import com.axonivy.utils.rule.engine.demo.InvoiceLine;

BigDecimal orderAmount = BigDecimal.ZERO;
for (InvoiceLine line : in.invoice.lines) {
  line.amount = line.unitPrice.multiply(BigDecimal.valueOf(line.quantity.longValue()));
  orderAmount = orderAmount.add(line.amount);
}
in.invoice.orderAmount = orderAmount;
```

The row `orderAmount` reads `in.invoice.orderAmount`: `9200.00` is sent, and rule 6 decides. With a fifth laptop the sum is 10,400.00, and rule 5 decides.

| Case | Where |
| --- | --- |
| A value is a short calculation | in the row: `in.invoice.total * 0.9` |
| A value takes several steps | in a Script before the element, then the row reads the field it sets |
| Your field has another name than the input | in the row: `in.customer.tier` |
| A result is needed in another field | in the row of the result: `in.order.discount` |

---

## Use it in your own process

1. Put your `.dmn` file in the folder `dmn` of your project, or create one, see [Create a new DMN from scratch].
2. In the process editor, open **Extensions › Program Elements** and add **BusinessRuleTask** to your process.
3. Open the element, go to **Configuration** and select the decision, or all decisions of the model.
4. Map every input in the group **Input**, and the results you need in the group **Output**.
5. Attach an Error Boundary Event with the error code `rule:engine`, see [Handle errors].

The mask shows the rows of the selected decision only with the inscription view of the VS Code extension in `vscode-designer` of this repository; the released Designer shows the rows of every decision of the project.

Your project needs the connector as a dependency in its `pom.xml`:

```xml
<dependency>
  <groupId>com.axonivy.utils.ruleengine</groupId>
  <artifactId>rule-engine</artifactId>
  <version>14.0.1-SNAPSHOT</version>
  <type>iar</type>
</dependency>
```

---

## See also

- [Create a new DMN from scratch]
- [Change rules without deployment]
- [Frequently asked questions]
