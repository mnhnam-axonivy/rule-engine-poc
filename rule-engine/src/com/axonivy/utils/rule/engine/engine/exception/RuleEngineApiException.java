package com.axonivy.utils.rule.engine.engine.exception;

import java.util.List;

import com.axonivy.utils.rule.engine.engine.entity.Message;

import jakarta.ws.rs.core.Response.Status;

/**
 * A call was refused: an unknown model or version, a change the life cycle of versions does not allow, an invalid DMN
 * file or a failed evaluation.
 */
public class RuleEngineApiException extends RuleEngineException {

  private static final long serialVersionUID = 1L;

  public static final String MODEL_NOT_FOUND = "MODEL_NOT_FOUND";
  public static final String VERSION_NOT_FOUND = "VERSION_NOT_FOUND";
  public static final String DECISION_NOT_FOUND = "DECISION_NOT_FOUND";
  public static final String NO_ACTIVE_VERSION = "NO_ACTIVE_VERSION";
  public static final String INVALID_MODEL = "INVALID_MODEL";
  public static final String INVALID_STATE = "INVALID_STATE";
  public static final String INVALID_REQUEST = "INVALID_REQUEST";
  public static final String EVALUATION_FAILED = "EVALUATION_FAILED";
  /** A version changes fields that processes map, so it cannot go live. */
  public static final String FIELDS_CHANGED = "FIELDS_CHANGED";
  /** A model has an input or a result of a type that is not supported, so it is not stored. */
  public static final String UNSUPPORTED_TYPE = "UNSUPPORTED_TYPE";
  public static final String UNKNOWN = "UNKNOWN";

  /** Unprocessable Content: the request was understood, its evaluation failed. {@link Status} has no constant for it. */
  private static final int UNPROCESSABLE_CONTENT = 422;

  private final int statusCode;
  private final String code;
  private final transient List<Message> details;

  public RuleEngineApiException(int statusCode, String code, String message, List<Message> details, Throwable cause) {
    super(message, cause);
    this.statusCode = statusCode;
    this.code = code == null ? UNKNOWN : code;
    this.details = details == null ? List.of() : List.copyOf(details);
  }

  public static RuleEngineApiException badRequest(String code, String message) {
    return badRequest(code, message, null, null);
  }

  public static RuleEngineApiException badRequest(String code, String message, List<Message> details, Throwable cause) {
    return new RuleEngineApiException(Status.BAD_REQUEST.getStatusCode(), code, message, details, cause);
  }

  public static RuleEngineApiException notFound(String code, String message) {
    return new RuleEngineApiException(Status.NOT_FOUND.getStatusCode(), code, message, null, null);
  }

  public static RuleEngineApiException conflict(String code, String message) {
    return conflict(code, message, null);
  }

  public static RuleEngineApiException conflict(String code, String message, List<Message> details) {
    return new RuleEngineApiException(Status.CONFLICT.getStatusCode(), code, message, details, null);
  }

  public static RuleEngineApiException unprocessable(String code, String message, List<Message> details) {
    return new RuleEngineApiException(UNPROCESSABLE_CONTENT, code, message, details, null);
  }

  /** @return the HTTP status code of the answer, or the one a REST API would answer with */
  public int statusCode() {
    return statusCode;
  }

  public String code() {
    return code;
  }

  /** @return the findings of the DMN engine, the changed fields or the types that are not supported */
  public List<Message> details() {
    return details == null ? List.of() : details;
  }

  /** @return true if there is no version of the model that can be evaluated */
  public boolean isModelMissing() {
    return MODEL_NOT_FOUND.equals(code) || NO_ACTIVE_VERSION.equals(code);
  }
}
