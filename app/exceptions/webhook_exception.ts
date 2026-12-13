import { Exception } from '@adonisjs/core/exceptions'

export default class WebhookException extends Exception {
  static status = 422
  static code = 'E_WEBHOOK_INVALID'

  static unknownTemplate() {
    const error = new WebhookException('The selected widget does not belong to this project')
    error.status = 422
    return error
  }
}
