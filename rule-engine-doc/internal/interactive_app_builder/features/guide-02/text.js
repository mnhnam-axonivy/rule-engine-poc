/**
 * Guide 02 — texts of the walkthrough. tour.chapter.<id> are the headings of the tutorial
 * page, word for word.
 */
import { ABOUT_RULES } from '../shared/project.js';

export const strings = {
  en: {
    'lang': 'en',
    'tour.intro.title': 'How the parts fit together',
    'tour.intro.text': 'See the Rules Engine block by block: the Axon Ivy Engine with its projects, the DMN engine that comes with the connector, and the way one decision takes between them. Afterwards the diagram stays in the tab Architecture.',
    'tour.intro.duration': 'about 3 min',
    'tour.chapter.parts': 'How the parts fit together',
    'tour.chapter.projects': 'The Ivy projects',
    'tour.chapter.library': 'The DMN engine in the connector',
    'tour.chapter.flow': 'A decision, block by block',

    'tour.ivy.title': 'Everything runs here',
    'tour.ivy.text': 'The Axon Ivy Engine: the Designer on your computer, later an engine on a server. It runs your processes, and it decides their rules too. There is nothing else to start.',
    'tour.decided.title': 'The rules are decided here',
    'tour.decided.text': 'The DMN engine of Apache KIE, in the libraries of the connector. It runs in the same JVM as your processes, evaluates the rules and answers what a process asks. It keeps no data of its own.',
    'tour.call.title': 'One call',
    'tour.call.text': 'The connector calls the DMN engine as a Java object: no network, no URL to configure. It hands over the file and the inputs of a decision, and the DMN engine answers with the result.',
    'tour.why.title': 'Why the rules stay apart',
    'tour.why.text': 'Rules change more often than processes, so nothing is compiled into them. The versions are files of the application, and every call brings one: a new version goes live while the engine and its processes keep running.',

    'tour.demo.title': 'Your project',
    'tour.demo.text': '`rule-engine-demo` stands for your own project. It has the processes, the process data and the rules: one `.dmn` file per model, in the folder `dmn`.',
    'tour.connector.title': 'The connector',
    'tour.connector.text': '`rule-engine` brings the Business Rule Task. It reads the inputs from the process data, calls the DMN engine and writes the result back. It keeps the versions of the rules, as files of the application, and can create a `.dmn` file from your process data.',
    'tour.requires.title': 'What you add',
    'tour.requires.text': 'Your project requires `rule-engine`, nothing else. The DMN engine comes with it.',
    'tour.portal.title': 'The Portal, if you use it',
    'tour.portal.text': 'Rule owners change rules in the Axon Ivy Portal, at Admin Settings › Rule Management. The Portal does not depend on the rule engine: it finds `Portal/RuleManagement` of the connector in the security context. Page 06 shows it.',

    'tour.jars.title': 'In the jars of the connector',
    'tour.jars.text': '`rule-engine` depends on `kie-dmn-core` and `kie-dmn-validation` 10.2.0 of Apache KIE: the DMN engine of the Kogito JIT executor. Its Maven build puts them into the `.iar` of the project, so a deployment brings them along. There is no image to pull and no container to run.',
    'tour.engine.title': 'DMN engine',
    'tour.engine.text': 'Apache KIE, the engine of Drools and Kogito. `JitDmnEngine` of the connector checks a `.dmn` file, or evaluates its decisions with inputs, as the JIT executor does. Every call brings the file: it compiles it, evaluates its decision tables, formulas and functions, and forgets it again.',
    'tour.timeout.title': 'Within a time limit',
    'tour.timeout.text': 'Each call runs on a thread of its own. One that takes longer than `RuleEngine.TimeoutSeconds`, 10 seconds here, is given up, and the Business Rule Task throws `rule:engine:timeout`.',
    'tour.editor.title': 'The editor project',
    'tour.editor.text': '`rule-engine-editor` is a project of its own, because the DMN editor of Apache KIE is big. Its dialog opens a rule for any process, and the Portal shows it in an iframe. The DMN engine checks a change, and it is saved as a new version.',

    'tour.flowProcess.title': 'The process asks',
    'tour.flowProcess.text': 'The page of the demo called the process with an invoice. A Script summed its lines, and the process reaches its Business Rule Task. This is in `in.invoice`:',
    'tour.flowConnector.title': 'The connector prepares the call',
    'tour.flowConnector.text': 'The model `invoice-discount` needs two inputs. The connector finds each in the process data by its name.',
    'tour.flowRegister.title': 'First the file is checked',
    'tour.flowRegister.text': '`dmn/invoice-discount.dmn` was never stored, so the connector lets the DMN engine check it first.',
    'tour.flowStored.title': 'Version 1',
    'tour.flowStored.text': 'The connector stores the file as version 1, in the files of the application, and it is active. This happens once, until the file changes.',
    'tour.flowEvaluate.title': 'Then the question',
    'tour.flowEvaluate.text': 'The connector hands the file of version 1 with the two inputs to the DMN engine. It compiles the file, evaluates it, and forgets it again.',
    'tour.flowDecide.title': 'The engine decides',
    'tour.flowDecide.text': 'It evaluates version 1, the active one. The rules are tried from the top; rule 6 is the first that matches:',
    'tour.flowResult.title': 'The answer',
    'tour.flowResult.text': 'The DMN engine answers with the result of every decision. The connector keeps the one of `discount`, and knows that version 1 decided.',
    'tour.flowWritten.title': 'Back in the process',
    'tour.flowWritten.text': 'The connector writes each output to the field with its name, in `in.invoice`, and the version to the case.',
    'tour.designer.title': 'The same in the Designer',
    'tour.designer.text': 'This is how the next pages show that round trip: the Business Rule Task on the canvas, and the DMN engine above it.',

    'about.rules': ABOUT_RULES
  }
};
