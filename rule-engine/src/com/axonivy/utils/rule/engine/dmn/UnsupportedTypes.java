package com.axonivy.utils.rule.engine.dmn;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;

import com.axonivy.utils.rule.engine.engine.entity.Message;
import com.axonivy.utils.rule.engine.engine.exception.RuleEngineApiException;
import com.axonivy.utils.rule.engine.mapping.DmnType;

/**
 * The inputs and results of a model whose types this version does not map, see {@link DmnType}: a date, a structure,
 * a list and so on, also no type at all and Any. Such a model is not stored, and no Business Rule Task evaluates it.
 */
public final class UnsupportedTypes {

  private interface Findings {
    String INPUT = "the input '%s' %s";
    String OUTPUT = "the output '%s' of the decision '%s' %s";
    String TYPE = "has the type %s";
    String NO_TYPE = "has no type";
  }

  private interface Summaries {
    String SUMMARY = "%s uses types that are not supported: %s. Supported are " + DmnType.DMN_NAMES + ".";
    String THE_MODEL = "The model '%s'";
  }

  private UnsupportedTypes() {}

  /** @return every input and result of the model with a type that is not supported, in words; empty if there is none */
  public static List<String> of(DmnModelInfo info) {
    return of(info, info.inputNames(), info.decisions());
  }

  /**
   * @param inputs the names of the inputs to check, e.g. the ones a decision needs
   * @param decisions the decisions whose results are checked
   */
  public static List<String> of(DmnModelInfo info, Collection<String> inputs, Collection<DmnModelInfo.Decision> decisions) {
    var findings = new ArrayList<String>();
    Map<String, String> inputTypes = info.inputTypes();
    for (String input : inputs) {
      String type = inputTypes.get(input);
      if (DmnType.ofDmn(type).isEmpty()) {
        findings.add(Findings.INPUT.formatted(input, described(type)));
      }
    }
    for (var decision : decisions) {
      for (var output : decision.outputs()) {
        if (DmnType.ofDmn(output.type()).isEmpty()) {
          findings.add(Findings.OUTPUT.formatted(output.name(), decision.name(), described(output.type())));
        }
      }
    }
    return findings;
  }

  /**
   * @param info what the model declares; null if it cannot be read, which the DMN engine reports
   * @throws RuleEngineApiException UNSUPPORTED_TYPE with the findings, if the model has any
   */
  public static void refuse(String model, DmnModelInfo info) {
    List<String> findings = info == null ? List.of() : of(info);
    if (!findings.isEmpty()) {
      throw RuleEngineApiException.badRequest(RuleEngineApiException.UNSUPPORTED_TYPE,
          summary(Summaries.THE_MODEL.formatted(model), findings), findings.stream().map(Message::error).toList(), null);
    }
  }

  /**
   * @param what what has the types, e.g. <code>The model 'discount'</code>
   * @param findings the findings of {@link #of}
   * @return one sentence with all findings and the supported types
   */
  public static String summary(String what, List<String> findings) {
    return Summaries.SUMMARY.formatted(what, String.join("; ", findings));
  }

  private static String described(String type) {
    return type == null ? Findings.NO_TYPE : Findings.TYPE.formatted(type);
  }
}
