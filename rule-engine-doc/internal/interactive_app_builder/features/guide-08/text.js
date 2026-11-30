/**
 * Guide 08 — texts of the walkthrough. tour.chapter.<id> are the headings of the tutorial
 * page, word for word.
 */
import { ABOUT_RULES } from '../shared/project.js';

export const strings = {
  en: {
    'lang': 'en',
    'tour.intro.title': 'When the rules cannot decide',
    'tour.intro.text': 'Watch the Business Rule Task throw its BPMN errors: the DMN engine answers too late, a model is missing. The Error Boundary Event decides how the process goes on.',
    'tour.intro.duration': 'about 3 min',
    'tour.chapter.timeout': 'The DMN engine answers too late',
    'tour.chapter.catch': 'Catch the error',
    'tour.chapter.missing': 'A model without a version',

    'tour.timeoutVar.title': 'RuleEngine.TimeoutSeconds',
    'tour.timeoutVar.text': 'How long a Business Rule Task waits for the result, 10 seconds by default. It holds for every Business Rule Task of the application.',
    'tour.timeoutSet.title': 'Two seconds',
    'tour.timeoutSet.text': 'Every Business Rule Task now waits two seconds at most.',
    'tour.slow.title': 'A slow DMN engine',
    'tour.slow.text': 'The DMN engine runs in the Axon Ivy Engine, so it is always there. This switch makes it answer too late, as it may with a very large model on a busy engine.',
    'tour.thrown.title': 'A BPMN error',
    'tour.thrown.text': 'After two seconds the element gives up. It does not fail with a stack trace: it throws `rule:engine:timeout`, an error with a code that a process can react to.',
    'tour.caught.title': 'Error Boundary Event',
    'tour.caught.text': 'The event on the Business Rule Task has the error code `rule:engine`. It catches the error, and the process continues from here.',
    'tour.otherPath.title': 'Another path',
    'tour.otherPath.text': 'The process ends at “not priced” instead of stopping, and the page of the demo shows the error. What this path does is up to you: a default value, a task for a person, a retry later.',
    'tour.logged.title': 'What the event did',
    'tour.logged.text': 'Its output code stored the error code and the message in the process data and wrote this line.',

    'tour.code.title': 'Error Code',
    'tour.code.text': 'Error codes are hierarchical. `rule:engine` catches every error of the Business Rule Task: timeout, dmn and mapping.',
    'tour.output.title': 'Output',
    'tour.output.text': '`error` is the error that was caught. Its code and message go into the process data, where the rest of the process can use them.',
    'tour.narrow.title': 'A narrower code',
    'tour.narrow.text': 'Now the event only catches `rule:engine:dmn`, the calls the DMN engine refuses. Use this to treat one error differently from the others.',
    'tour.unhandled.title': 'Unhandled',
    'tour.unhandled.text': 'The DMN engine is slow again, so the error is `rule:engine:timeout`. No event fits it: the process stops at the Business Rule Task.',
    'tour.unhandledLog.title': 'Unhandled error',
    'tour.unhandledLog.text': 'The log names the error. In a real application the case would now be in the error state, waiting for an administrator.',

    'tour.autoDeploy.title': 'AutoDeploy',
    'tour.autoDeploy.text': 'With `true` a project brings its models along: the element stores the `.dmn` file as a version before it evaluates it.',
    'tour.off.title': 'Switched off',
    'tour.off.text': 'Now the project sends nothing. The models have to reach the application another way, through its Java API or a Rules UI.',
    'tour.notLoaded.title': 'No version',
    'tour.notLoaded.text': 'There is no version of the model, so there is nothing to evaluate. The element throws `rule:engine:dmn` with the code `MODEL_NOT_FOUND`.',
    'tour.refused.title': 'One event for all of them',
    'tour.refused.text': '`rule:engine` catches `rule:engine:dmn` too: one event with `rule:engine` is the least every Business Rule Task should have. Retrying would not help here, though: the model has to be loaded first.',

    'about.rules': ABOUT_RULES
  }
};
