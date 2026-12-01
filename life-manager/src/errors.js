export class AppError extends Error {
  constructor(statusCode, message, code = 'BAD_REQUEST') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const notFound = (what = 'Dữ liệu') =>
  new AppError(404, `${what} không tồn tại`, 'NOT_FOUND');
