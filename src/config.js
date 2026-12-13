require('dotenv').config();

module.exports = {
  mysql: {
    host: process.env.MYSQL_HOST || 'localhost',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'search_poc',
  },
  es: {
    node: process.env.ES_NODE || 'http://localhost:9200',
    index: process.env.ES_INDEX || 'products_search',
  },
  port: Number(process.env.PORT || 3000),
  minResults: Number(process.env.MIN_RESULTS || 1),
};
