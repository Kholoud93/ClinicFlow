// Documents kept on a patient's file: lab results, scans, reports, referrals.
export const FILE_CATEGORIES = ['lab', 'radiology', 'report', 'referral', 'other']
export const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
// Stored in the database with the record, so kept small: phone photos are shrunk in the browser first.
export const FILE_MAX_BYTES = 5 * 1024 * 1024
