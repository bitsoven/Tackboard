import { BaseMail } from '@adonisjs/mail'
import mail from '@adonisjs/mail/services/main'
import type Report from '#models/report'

export default class NewMessageMail extends BaseMail {
  constructor(
    private report: Report,
    private body: string,
    private reportUrl: string,
    private to: string
  ) {
    super()
  }

  prepare() {
    this.message.to(this.to)
    this.message.subject(`New reply on: ${this.report.title}`)
    this.message.html(`
      <p>A reporter replied on <strong>${this.escape(this.report.title)}</strong>.</p>
      <blockquote>${this.escape(this.body)}</blockquote>
      <p><a href="${this.escape(this.reportUrl)}">Open the conversation</a></p>
    `)
    this.message.text(
      `New reply on ${this.report.title}:\n\n${this.body}\n\nOpen it: ${this.reportUrl}`
    )
  }

  private escape(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }
}

export function sendNewMessageMail(
  report: Report,
  body: string,
  reportUrl: string,
  to: string
): Promise<unknown> {
  return mail.use().send(new NewMessageMail(report, body, reportUrl, to))
}
