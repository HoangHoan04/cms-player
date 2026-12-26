export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'header-max-length': [2, 'always', 72],
    // Tiếng Việt hay mở đầu bằng tên riêng (README, API), nên không bắt chữ thường
    'subject-case': [0],
    // Thân commit có thể chứa đường dẫn dài
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
  },
};
