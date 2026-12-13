import { BaseMail } from '@adonisjs/mail'
import mail from '@adonisjs/mail/services/main'
import type Report from '#models/report'

export default class NewReportMail extends BaseMail {
  constructor(
    private report: Report,
    private projectName: string,
    private reportUrl: string,
    private to: string
  ) {
    super()
  }

  prepare() {
    this.message.to(this.to)
    this.message.subject(`New report in ${this.projectName}: ${this.report.title}`)
    this.message.html(`
      <p>A new report was submitted to <strong>${this.escape(this.projectName)}</strong>.</p>
      <p><strong>${this.escape(this.report.title)}</strong></p>
      <p>Reporter: ${this.escape(this.report.reporterEmail ?? 'unknown')}</p>
      <p><a href="${this.escape(this.reportUrl)}">Open the report</a></p>
    `)
    this.message.text(
      `New report in ${this.projectName}: ${this.report.title}\n` +
        `Reporter: ${this.report.reporterEmail ?? 'unknown'}\n` +
        `Open it: ${this.reportUrl}`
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

export function sendNewReportMail(
  report: Report,
  projectName: string,
  reportUrl: string,
  to: string
): Promise<unknown> {
  return mail.use().send(new NewReportMail(report, projectName, reportUrl, to))
}
