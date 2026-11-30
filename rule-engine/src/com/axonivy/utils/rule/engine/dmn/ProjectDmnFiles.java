package com.axonivy.utils.rule.engine.dmn;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileSystem;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Stream;

import ch.ivyteam.ivy.application.project.Project;
import ch.ivyteam.ivy.environment.Ivy;

/**
 * The .dmn files of an Ivy project. They are the source of the versions that a project stores.
 */
public final class ProjectDmnFiles {

  /** Folder of a project where new .dmn files are generated. */
  public static final String DMN_FOLDER = "dmn";
  public static final String DMN_EXTENSION = ".dmn";
  private static final int MAX_DEPTH = 8;
  private static final long LISTING_TTL_MILLIS = 3000;
  /** Build output and dependencies hold copies, not sources; so do hidden folders. */
  private static final Set<String> IGNORED_FOLDERS = Set.of("target", "classes", "node_modules");
  private static final String UNLISTABLE = "Cannot list the .dmn files of project %s";
  private static final String UNREADABLE = "Cannot read %s";
  private static final String UNREADABLE_PACKED = "Cannot read the packed project %s";

  /**
   * @param model name of the model: the file name without extension
   * @param path location of the file
   * @param project name of the project that owns the file
   * @param application the Ivy application of the project and its version, e.g. <code>invoice-app v3</code>
   */
  public record DmnFile(String model, Path path, String project, String projectVersion, String application) {

    /** @return path of the file inside of its project, e.g. <code>dmn/discount.dmn</code> */
    public String relativePath(Path projectDirectory) {
      return projectDirectory.relativize(path).toString().replace('\\', '/');
    }
  }

  /**
   * @param hash fingerprint of the content. Line endings are ignored.
   * @param info decisions and inputs of the file, null if the file cannot be parsed
   */
  public record LoadedDmn(DmnFile file, String content, String hash, DmnModelInfo info, String parseError) {}

  private record Listing(long loadedAt, List<DmnFile> files) {}

  private record CachedContent(long lastModified, long size, LoadedDmn loaded) {}

  private static final Map<Long, Listing> LISTINGS = new ConcurrentHashMap<>();
  private static final Map<Path, CachedContent> CONTENTS = new ConcurrentHashMap<>();
  /** Where an .iar keeps the files of the project. */
  private static final String PACKED_ROOT = "/META-INF/ivy";
  /** The .iar files of deployed projects, opened as zip file systems. */
  private static final Map<Path, FileSystem> PACKED = new ConcurrentHashMap<>();

  private ProjectDmnFiles() {}

  /**
   * @return all .dmn files of the project and of the projects it requires. A model of the project itself hides
   *         an equally named model of a required project.
   */
  public static List<DmnFile> list(Project project) {
    if (project == null) {
      return List.of();
    }
    var cached = LISTINGS.get(project.id());
    if (cached != null && System.currentTimeMillis() - cached.loadedAt() < LISTING_TTL_MILLIS) {
      return cached.files();
    }
    var files = new ArrayList<DmnFile>();
    Stream.concat(Stream.of(project), project.allRequiredProjects())
        .forEach(source -> filesOf(source).stream()
            .filter(file -> files.stream().noneMatch(known -> known.model().equals(file.model())))
            .forEach(files::add));
    var listing = List.copyOf(files);
    LISTINGS.put(project.id(), new Listing(System.currentTimeMillis(), listing));
    return listing;
  }

  public static Optional<DmnFile> find(Project project, String model) {
    return list(project).stream().filter(file -> file.model().equals(model)).findFirst();
  }

  /** Forgets cached listings, e.g. after a file was generated. */
  public static void refresh() {
    LISTINGS.clear();
  }

  /** @return the files of one project, without the projects it requires */
  public static List<DmnFile> filesOf(Project project) {
    Path root = root(project.directory());
    if (root == null) {
      return List.of();
    }
    try (Stream<Path> paths = Files.walk(root, MAX_DEPTH)) {
      return paths
          .filter(path -> path.getFileName() != null && path.getFileName().toString().endsWith(DMN_EXTENSION))
          .filter(path -> !isIgnored(root.relativize(path)))
          .filter(Files::isRegularFile)
          .sorted()
          .map(path -> new DmnFile(modelName(path), path, project.name(), version(project), application(project)))
          .toList();
    } catch (IOException | RuntimeException ex) {
      Ivy.log().warn(UNLISTABLE.formatted(project.name()), ex);
      return List.of();
    }
  }

  /**
   * Reads and parses a file. Unchanged files are served from memory.
   */
  public static LoadedDmn load(DmnFile file) {
    try {
      long lastModified = Files.getLastModifiedTime(file.path()).toMillis();
      long size = Files.size(file.path());
      var cached = CONTENTS.get(file.path());
      if (cached != null && cached.lastModified() == lastModified && cached.size() == size) {
        return cached.loaded();
      }
      String content = Files.readString(file.path(), StandardCharsets.UTF_8);
      var loaded = parsed(file, content);
      CONTENTS.put(file.path(), new CachedContent(lastModified, size, loaded));
      return loaded;
    } catch (IOException ex) {
      throw new IllegalStateException(UNREADABLE.formatted(file.path()), ex);
    }
  }

  private static LoadedDmn parsed(DmnFile file, String content) {
    try {
      return new LoadedDmn(file, content, DmnHash.of(content), DmnModelInfo.parse(content), null);
    } catch (IllegalArgumentException ex) {
      return new LoadedDmn(file, content, DmnHash.of(content), null, ex.getMessage());
    }
  }

  /**
   * Where the files of a project are. In the Designer that is the folder of the project. An engine keeps a deployed
   * project packed: {@link Project#directory()} is then its .iar file, a zip with the files of the project under
   * META-INF/ivy. Paths into it can be read like any other; they cannot be written.
   *
   * @return the root of the files, or null if there is none
   */
  public static Path root(Path directory) {
    if (directory == null) {
      return null;
    }
    if (Files.isDirectory(directory)) {
      return directory;
    }
    if (!Files.isRegularFile(directory)) {
      return null;
    }
    FileSystem packed = PACKED.computeIfAbsent(directory.toAbsolutePath().normalize(), ProjectDmnFiles::open);
    if (packed == null) {
      return null;
    }
    Path files = packed.getPath(PACKED_ROOT);
    return Files.isDirectory(files) ? files : packed.getPath("/");
  }

  private static FileSystem open(Path iar) {
    try {
      // stays open: a deployed version of a project never changes, a new one is a new file
      return FileSystems.newFileSystem(iar);
    } catch (IOException | RuntimeException ex) {
      Ivy.log().warn(UNREADABLE_PACKED.formatted(iar), ex);
      return null;
    }
  }

  public static String modelName(Path path) {
    String fileName = path.getFileName().toString();
    return fileName.substring(0, fileName.length() - DMN_EXTENSION.length());
  }

  private static boolean isIgnored(Path relativePath) {
    for (Path segment : relativePath) {
      String folder = segment.toString();
      if (IGNORED_FOLDERS.contains(folder) || folder.startsWith(".")) {
        return true;
      }
    }
    return false;
  }

  private static String version(Project project) {
    try {
      return project.mavenCoordinates().version();
    } catch (RuntimeException ex) {
      return null;
    }
  }

  private static String application(Project project) {
    try {
      var application = project.app();
      return application.name() + " v" + application.version();
    } catch (RuntimeException ex) {
      return project.name();
    }
  }
}
