import User from '#models/user'

export type UpdateAccountPayload = {
  fullName?: string | null
  email?: string
  password?: string
}

export default class AccountService {
  /**
   * Apply account changes for a user. Only the fields present on the payload
   * are updated. The password is re-hashed by the User model's auth hook, so
   * it is passed through as plain text.
   */
  /**
   * Toggle the email notifications a user receives for their projects.
   */
  static async updateNotificationPreferences(
    userId: number,
    data: { notifyNewReport: boolean; notifyNewMessage: boolean }
  ): Promise<User> {
    const user = await User.findOrFail(userId)
    user.notifyNewReport = data.notifyNewReport
    user.notifyNewMessage = data.notifyNewMessage
    await user.save()
    return user
  }

  static async update(userId: number, data: UpdateAccountPayload): Promise<User> {
    const user = await User.findOrFail(userId)
    if (data.fullName !== undefined) user.fullName = data.fullName
    if (data.email !== undefined) user.email = data.email
    if (data.password) user.password = data.password
    await user.save()
    return user
  }
}
