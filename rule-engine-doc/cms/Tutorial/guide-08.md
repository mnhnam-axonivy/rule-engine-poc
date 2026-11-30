# Handle errors

The DMN engine runs inside the Axon Ivy Engine: there is no connection that can break. It can still answer too late, or refuse a call. In each of these cases the Business Rule Task throws a **BPMN error**, and your process decides what happens next.

> **Walkthrough:** the button next to the title plays this page in a simulated Designer: the DMN engine is slowed down, a model is missing, the Error Boundary Event catches the errors, and you see what happens without it.

---

## The DMN engine answers too late

A Business Rule Task waits for the DMN engine as long as the variable `RuleEngine.TimeoutSeconds` says, 10 seconds by default. Then it gives up and throws `rule:engine:timeout`. The variable holds for every Business Rule Task of the application, which is why the element has no field for a timeout. As a variable it can be overridden on an engine without a new build.

The DMN engine compiles the model with every call: a small table takes some 15 milliseconds, a table of 1,000 rules about a quarter of a second. A timeout therefore points to a very large model, or to an Axon Ivy Engine that is overloaded.

In the demo the process does not fail. An **Error Boundary Event** on the element catches the error, and the process continues on another path to the end **not priced**. It returns the error, and the page of **Rule Engine Demo: invoice discount** shows it in red.

---

## Catch the error

The Error Boundary Event of the demo has the error code `rule:engine`. Error codes are hierarchical: `rule:engine` catches every error of the Business Rule Task.

| Error code | Thrown when | Typical reaction |
| --- | --- | --- |
| `rule:engine:timeout` | The DMN engine did not answer within `RuleEngine.TimeoutSeconds`. | Retry later, or continue with a default. |
| `rule:engine:dmn` | The call was refused: unknown model or decision, invalid DMN file, failed evaluation. | Fix the model or the data. Retrying does not help. |
| `rule:engine:mapping` | The element does not fit the decision: no decision selected, an input without a process data field, a result that does not fit its field. | Fix the process. Retrying does not help. |

Catch one error code to treat it differently from the others, for example `rule:engine:timeout` on one boundary event and `rule:engine` on a second one.

In the output code of the boundary event, `error` is the error that was caught:

```java
in.errorCode = error.getErrorCode();
in.errorMessage = error.getMessage();
```

| Attribute of the error | Content |
| --- | --- |
| `ruleEngineModel` | The name of the model. |
| `ruleEngineCode` | For `rule:engine:dmn`: the code, such as `MODEL_NOT_FOUND`, `NO_ACTIVE_VERSION`, `DECISION_NOT_FOUND`, `EVALUATION_FAILED` or `INVALID_MODEL`. |
| `ruleEngineDetails` | For `rule:engine:dmn`: the findings of the DMN engine as text. |

Without an Error Boundary Event that fits, the error is unhandled: the process stops at the Business Rule Task. An Error Start Event with the same code catches it for the whole project instead.

---

## A model without a version

Normally a project brings its models along: the element stores the `.dmn` file as a version before it evaluates it. With `RuleEngine.AutoDeploy` set to `false` it does not, and the version has to come another way, through the Portal or the Java API.

If there is no version, the element throws `rule:engine:dmn` with the code `MODEL_NOT_FOUND`; if no version is active, with `NO_ACTIVE_VERSION`. The error message names the model:

```text
There is no model 'invoice-discount'.
```

The same error code covers everything the DMN engine refuses. A decision that cannot be evaluated, for example because an input it needs has no value, or a value that is not one of the allowed values of its type, answers `EVALUATION_FAILED` with the reason.

---

## See also

- [Run it in production]: the checklist for the rule engine on a production engine.
- [Set up and run your first decision]
- [Use an existing DMN decision]
