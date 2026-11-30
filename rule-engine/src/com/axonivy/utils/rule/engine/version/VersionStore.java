package com.axonivy.utils.rule.engine.version;

import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.regex.Pattern;

import com.axonivy.utils.rule.engine.api.ModelVersion;
import com.axonivy.utils.rule.engine.api.RegisterVersionRequest;
import com.axonivy.utils.rule.engine.api.VersionSource;
import com.axonivy.utils.rule.engine.api.VersionStatus;
import com.axonivy.utils.rule.engine.client.exception.RuleEngineApiException;
import com.axonivy.utils.rule.engine.dmn.DmnHash;
import com.axonivy.utils.rule.engine.dmn.DmnModelInfo;

import ch.ivyteam.ivy.environment.Ivy;

/**
 * Changes are serialized within this engine only. In a cluster, the file area has to be on a shared file system, and
 * two nodes changing the same model at the same moment are not coordinated.
 */
public final class VersionStore {

  private static final Pattern MODEL_NAME = Pattern.compile("[A-Za-z0-9](?:[A-Za-z0-9._-]{0,198}[A-Za-z0-9_-])?");
  private static final Object CHANGES = new Object();
  private static final int DESCRIBED_VERSIONS = 100;
  private static final String NO_CONTENT = "The request needs the DMN file in 'content'.";
  private static final String STORED = "Rule engine: stored version %d of model '%s' (source %s, %s)";
  private static final String EFFECTIVE = "Rule engine: version %d of model '%s' reached its effective date";
  private static final String NOT_A_DRAFT = "Only a draft can be approved. Version %d of '%s' is %s.";
  private static final String RETIRE_ACTIVE = "Version %d of '%s' is active. Activate another version or roll back "
      + "before retiring it.";
  private static final String FIRST_ACTIVE = "Version %d of '%s' is the first active version, there is nothing to "
      + "roll back to.";
  private static final String NO_VERSION = "Model '%s' has no version %d.";
  private static final String NO_MODEL = "There is no model '%s'.";
  private static final String NO_ACTIVE_VERSION = "Model '%s' has no active version. Activate one of its versions first.";
  private static final String INVALID_NAME = "Invalid model name '%s'. Use letters, digits, '.', '_' and '-' (max. 200 "
      + "characters, not ending with '.').";
  /** What the versions read last decide and need, by the hash of their file: a version is parsed once. */
  private static final Map<String, DmnModelInfo> DESCRIBED = Collections.synchronizedMap(new LinkedHashMap<>(16, 0.75f, true) {
    private static final long serialVersionUID = 1L;

    @Override
    protected boolean removeEldestEntry(Map.Entry<String, DmnModelInfo> eldest) {
      return size() > DESCRIBED_VERSIONS;
    }
  });

  private final VersionFiles files;

  private VersionStore(VersionFiles files) {
    this.files = files;
  }

  public static VersionStore current() {
    return new VersionStore(VersionFiles.ofApplication());
  }

  public Path directory() {
    return files.root();
  }

  /**
   * Stores the content as a new version of the model. Content that is stored already is not stored again: its version
   * is answered, with <code>created</code> false. The content is not checked here, the DMN engine checks it
   * before: see {@link com.axonivy.utils.rule.engine.deploy.ModelDeployer}.
   */
  public ModelVersion register(String model, RegisterVersionRequest request) {
    requireValidName(model);
    if (request == null || request.content() == null || request.content().isBlank()) {
      throw RuleEngineApiException.badRequest(RuleEngineApiException.INVALID_REQUEST, NO_CONTENT);
    }
    String content = request.content();
    String hash = DmnHash.of(content);
    VersionSource source = request.source() == null ? VersionSource.API : request.source();
    synchronized (CHANGES) {
      var index = files.read(model).orElseGet(() -> ModelIndex.of(model));
      boolean changed = activateDue(index);
      var existing = stored(model, index, hash);
      var entry = existing.orElseGet(() -> newVersion(model, index, request, source, content));
      if (shouldActivate(request, source, entry, index)) {
        activate(index, entry, request.author(), request.effectiveDate(), false);
        changed = true;
      }
      if (changed || existing.isEmpty()) {
        files.write(model, index);
      }
      if (existing.isEmpty()) {
        Ivy.log().info(STORED.formatted(entry.version, model, entry.source, entry.status));
      }
      return entry.toApi(model, existing.isEmpty());
    }
  }

  public ModelVersion approve(String model, int version) {
    return change(model, index -> {
      var entry = require(index, model, version);
      if (entry.status != VersionStatus.DRAFT) {
        throw invalidState(NOT_A_DRAFT.formatted(version, model, entry.status.name().toLowerCase()));
      }
      entry.status = VersionStatus.APPROVED;
      return entry;
    });
  }

  /** Makes a version live, now or at the effective date. The version that was active is retired. */
  public ModelVersion activate(String model, int version, String user, OffsetDateTime effectiveDate) {
    return change(model, index -> {
      var entry = require(index, model, version);
      activate(index, entry, user, effectiveDate, false);
      return entry;
    });
  }

  public ModelVersion retire(String model, int version) {
    return change(model, index -> {
      var entry = require(index, model, version);
      if (entry.status == VersionStatus.ACTIVE) {
        throw invalidState(RETIRE_ACTIVE.formatted(version, model));
      }
      if (entry.status == VersionStatus.APPROVED) {
        entry.effectiveDate = null; // a planned activation is cancelled; a version that was live keeps its date
      }
      entry.status = VersionStatus.RETIRED;
      return entry;
    });
  }

  /** Activates the version that was active before the current one. */
  public ModelVersion rollback(String model, String user) {
    return change(model, index -> {
      var active = index.active().orElseThrow(() -> noActiveVersion(model));
      if (active.previousVersion == null) {
        throw invalidState(FIRST_ACTIVE.formatted(active.version, model));
      }
      var previous = require(index, model, active.previousVersion);
      activate(index, previous, user, null, true);
      return previous;
    });
  }

  public void delete(String model) {
    synchronized (CHANGES) {
      index(model);
      files.delete(model);
    }
  }

  public List<String> models() {
    return files.models().stream().filter(VersionStore::isValidName).toList();
  }

  public boolean exists(String model) {
    return isValidName(model) && files.read(model).isPresent();
  }

  public List<ModelVersion> versions(String model) {
    return index(model).newestFirst().stream().map(entry -> entry.toApi(model, null)).toList();
  }

  public ModelVersion version(String model, int version) {
    return require(index(model), model, version).toApi(model, null);
  }

  public String content(String model, int version) {
    require(index(model), model, version);
    return files.content(model, version);
  }

  /**
   * @return the version that answers evaluations. A version whose effective date has been reached is activated
   *         first.
   * @throws RuleEngineApiException MODEL_NOT_FOUND or NO_ACTIVE_VERSION
   */
  public ModelVersion active(String model) {
    var index = index(model);
    return index.active().orElseThrow(() -> noActiveVersion(model)).toApi(model, null);
  }

  /** @return what a version decides and needs, read from its DMN file; null if the file cannot be read as DMN */
  public DmnModelInfo describe(ModelVersion version) {
    String content = content(version.model(), version.version());
    // by content, not by version: a model that is deleted and stored again starts with version 1 again
    String hash = DmnHash.of(content);
    DmnModelInfo known = DESCRIBED.get(hash);
    if (known != null) {
      return known;
    }
    DmnModelInfo info = DmnModelInfo.tryParse(content).orElse(null);
    if (info != null) {
      DESCRIBED.put(hash, info);
    }
    return info;
  }

  /** @return the versions of the model, with the versions whose effective date has been reached activated */
  private ModelIndex index(String model) {
    requireValidName(model);
    var index = files.read(model).orElseThrow(() -> modelNotFound(model));
    if (index.due(now()).isEmpty()) {
      return index;
    }
    synchronized (CHANGES) {
      var current = files.read(model).orElseThrow(() -> modelNotFound(model));
      if (activateDue(current)) {
        files.write(model, current);
      }
      return current;
    }
  }

  private ModelVersion change(String model, Function<ModelIndex, ModelIndex.Entry> change) {
    requireValidName(model);
    synchronized (CHANGES) {
      var index = files.read(model).orElseThrow(() -> modelNotFound(model));
      activateDue(index);
      var changed = change.apply(index);
      files.write(model, index);
      return changed.toApi(model, null);
    }
  }

  private ModelIndex.Entry newVersion(String model, ModelIndex index, RegisterVersionRequest request,
      VersionSource source, String content) {
    var entry = new ModelIndex.Entry();
    entry.version = index.nextVersion();
    entry.status = VersionStatus.DRAFT;
    entry.source = source;
    entry.author = request.author();
    entry.description = request.description();
    entry.createdAt = now();
    files.writeContent(model, entry.version, content);
    index.versions.add(entry);
    return entry;
  }

  /** @return the newest version whose DMN file has this content, line endings ignored */
  private Optional<ModelIndex.Entry> stored(String model, ModelIndex index, String hash) {
    return index.newestFirst().stream()
        .filter(entry -> hash.equals(DmnHash.of(files.content(model, entry.version))))
        .findFirst();
  }

  /**
   * The source of truth rule.
   * <ul>
   * <li>An explicit choice of the caller always wins.</li>
   * <li>The first version of a model goes live at once.</li>
   * <li>A project deployment goes live as long as the active version also came from a project.</li>
   * <li>Everything else stays a draft: a version activated from the Portal is never overwritten by a deployment.</li>
   * </ul>
   */
  private static boolean shouldActivate(RegisterVersionRequest request, VersionSource source,
      ModelIndex.Entry candidate, ModelIndex index) {
    if (candidate.status == VersionStatus.ACTIVE) {
      return false;
    }
    if (request.activate() != null) {
      return request.activate();
    }
    if (request.effectiveDate() != null) {
      return true; // an effective date is a request to go live at that time
    }
    var active = index.active();
    if (active.isEmpty()) {
      return true;
    }
    return source == VersionSource.PROJECT && active.get().source == VersionSource.PROJECT;
  }

  private static boolean activateDue(ModelIndex index) {
    var due = index.due(now());
    for (var entry : due) {
      // live from its effective date: no evaluation ran in between, this read is the first after it
      goLive(index, entry, entry.activatedBy, entry.effectiveDate, false);
      Ivy.log().info(EFFECTIVE.formatted(entry.version, index.model));
    }
    return !due.isEmpty();
  }

  private static void activate(ModelIndex index, ModelIndex.Entry entry, String user, OffsetDateTime effectiveDate,
      boolean rollback) {
    if (entry.status == VersionStatus.ACTIVE) {
      return;
    }
    var now = now();
    if (effectiveDate != null && effectiveDate.isAfter(now)) {
      // goes live later: the first read after the effective date activates it
      entry.status = VersionStatus.APPROVED;
      entry.effectiveDate = effectiveDate.withOffsetSameInstant(ZoneOffset.UTC);
      entry.activatedBy = user;
      return;
    }
    goLive(index, entry, user, now, rollback);
  }

  private static void goLive(ModelIndex index, ModelIndex.Entry entry, String user, OffsetDateTime from,
      boolean rollback) {
    var current = index.active();
    current.ifPresent(active -> active.status = VersionStatus.RETIRED);
    if (!rollback) {
      // a rollback keeps the history of the target, so repeated rollbacks walk further back
      entry.previousVersion = current.map(active -> active.version).orElse(null);
    }
    entry.status = VersionStatus.ACTIVE;
    entry.effectiveDate = from;
    entry.activatedBy = user;
  }

  /** Times are stored in UTC. */
  private static OffsetDateTime now() {
    return OffsetDateTime.now(ZoneOffset.UTC);
  }

  private static ModelIndex.Entry require(ModelIndex index, String model, int version) {
    return index.find(version).orElseThrow(
        () -> RuleEngineApiException.notFound(RuleEngineApiException.VERSION_NOT_FOUND, NO_VERSION.formatted(model, version)));
  }

  private static boolean isValidName(String model) {
    return model != null && MODEL_NAME.matcher(model).matches();
  }

  private static void requireValidName(String model) {
    if (!isValidName(model)) {
      throw RuleEngineApiException.badRequest(RuleEngineApiException.INVALID_REQUEST, INVALID_NAME.formatted(model));
    }
  }

  private static RuleEngineApiException modelNotFound(String model) {
    return RuleEngineApiException.notFound(RuleEngineApiException.MODEL_NOT_FOUND, NO_MODEL.formatted(model));
  }

  private static RuleEngineApiException noActiveVersion(String model) {
    return RuleEngineApiException.conflict(RuleEngineApiException.NO_ACTIVE_VERSION, NO_ACTIVE_VERSION.formatted(model));
  }

  private static RuleEngineApiException invalidState(String message) {
    return RuleEngineApiException.conflict(RuleEngineApiException.INVALID_STATE, message);
  }
}
