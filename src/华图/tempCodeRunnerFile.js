/**
 * 华图教育-职位库
 */

import axios from "axios";
import { logger } from "../../util/logUtil.js";
import { FIELD_LABELS } from "./fieldLabels.js";
import { load } from "cheerio";
import { initDb } from "./db.js";

const request = axios.create({
  timeout: 1000 * 5,
});

const { close, insertOne } = initDb();

const cacheMap = {};
const getKeysByLabel = (label) => {
  const cacheKey = `${label}`;
  if (cacheKey in cacheMap) return cacheMap[cacheKey];

  let key;
  for (const [k, v] of Object.entries(FIELD_LABELS)) {
    if (v === label) {
      key = k;
      break;
    }
  }
  cacheMap[cacheKey] = key;
  return key;
};

// 解析分页
async function getPage(page) {
  const url = `https://www.sydw8.com/szyfzwb/2025/1/search/search.php?page=${page}&zwk_sheng=%E6%B9%96%E5%8C%97&zwk_diqu=&zwk_xl=`;
  const resp = await request({
    url,
    method: "get",
  });
  const $ = load(resp.data);
  const urls = [];
  $(".table.zwss.pc_show tbody tr td:nth-child(8) a").each((_, item) => {
    urls.push(item.attribs["dataurl"]);
  });
  return urls;
}

// 解析详情
async function parseInfo(url) {
  const resp = await request({
    url,
    method: "get",
  });
  const $ = load(resp.data);
  const data = {};
  $(".table.table02.zxxq tbody tr").each((index, tr) => {
    const tds = $(tr).find("td");
    const label = tds.eq(0).text().trim();
    const value = tds.eq(1).text().trim();
    let key = getKeysByLabel(label);

    // 特殊情况单独处理
    if (index === 3) {
      key = "district";
    }

    if (index === 53) {
      key = "district_2";
    }

    if (key) {
      data[key] = value;
    } else {
      logger.error(`parseInfo|${index}:${key}|${label}|FIELD_LABELS未命中`);
    }
  });
  insertOne(data);
}

async function saveData() {
  while (true) {}
}

async function main() {
  await parseInfo("https://www.sydw8.com/szyfzwb/2025/1/zhiwei/17184514.html");
}

main()
  .catch((err) => logger.error(err))
  .finally(() => {
    close();
  });
