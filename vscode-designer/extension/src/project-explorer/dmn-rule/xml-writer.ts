export type XmlAttributes = Record<string, string | number | boolean>;

const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const attributesText = (attributes: XmlAttributes) =>
  Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${escape(String(value))}"`)
    .join('');

/** Writes indented XML, one element per line. */
export class XmlWriter {
  private content = '';
  private depth = 0;

  line(text: string) {
    this.content += `${text}\n`;
  }

  open(element: string, attributes: XmlAttributes = {}) {
    this.content += `${this.indent()}<${element}${attributesText(attributes)}>\n`;
    this.depth++;
  }

  empty(element: string, attributes: XmlAttributes = {}) {
    this.content += `${this.indent()}<${element}${attributesText(attributes)}/>\n`;
  }

  text(element: string, text: string) {
    this.content += `${this.indent()}<${element}>${escape(text)}</${element}>\n`;
  }

  close(element: string) {
    this.depth--;
    this.content += `${this.indent()}</${element}>\n`;
  }

  toString() {
    return this.content;
  }

  private indent() {
    return '  '.repeat(this.depth);
  }
}
