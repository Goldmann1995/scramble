const fs = require('fs-extra');
const path = require('path');
const { minify } = require("terser"); // 用于混淆和压缩 JavaScript
const cssnano = require('cssnano'); // 用于进一步压缩 CSS
const postcss = require('postcss'); // 用于处理 CSS

async function build() {
  console.log('开始构建扩展...');

  // 清空 dist 目录
  await fs.emptyDir('dist');

  // 构建函数 - 会被 Chrome 和 Firefox 各调用一次
  async function buildForBrowser(browserName, manifestSource) {
    console.log(`构建 ${browserName} 版本...`);
    
    const targetDir = `dist/${browserName}`;
    
    // 复制源文件到目标目录
    await fs.copy('src', targetDir);
    
    // 复制对应的 manifest.json
    await fs.copy(manifestSource, path.join(targetDir, 'manifest.json'));

    // 1. 混淆和压缩所有 JavaScript 文件
    const jsFiles = await findFiles(targetDir, '.js');
    for (const file of jsFiles) {
      try {
        const code = await fs.readFile(file, 'utf8');
        
        // 使用 terser 进行混淆和压缩
        const result = await minify(code, {
          compress: {
            drop_console: true, // 移除 console.log 等语句
            drop_debugger: true // 移除 debugger 语句
          },
          mangle: {
            // 高级混淆选项：可以保留某些不想被混淆的变量名
            reserved: [] // 在这里添加不想被混淆的变量名，如 ['chrome', 'browser']
          },
          keep_fnames: false, // 不保留函数名
          keep_classnames: false // 不保留类名
        });

        if (result.error) {
          console.error(`压缩 ${file} 时出错:`, result.error);
          continue;
        }

        await fs.writeFile(file, result.code);
        console.log(`✓ 已压缩: ${path.relative(targetDir, file)}`);
      } catch (error) {
        console.error(`处理文件 ${file} 时出错:`, error);
      }
    }

    // 2. 压缩所有 CSS 文件
    const cssFiles = await findFiles(targetDir, '.css');
    for (const file of cssFiles) {
      try {
        const cssCode = await fs.readFile(file, 'utf8');
        
        // 使用 cssnano 进行 CSS 压缩
        const result = await postcss([cssnano]).process(cssCode, {
          from: file,
          to: file
        });

        await fs.writeFile(file, result.css);
        console.log(`✓ 已压缩: ${path.relative(targetDir, file)}`);
      } catch (error) {
        console.error(`处理 CSS 文件 ${file} 时出错:`, error);
      }
    }

    // 3. （可选）压缩 HTML 文件 - 移除注释、多余空格等
    const htmlFiles = await findFiles(targetDir, '.html');
    for (const file of htmlFiles) {
      try {
        let htmlContent = await fs.readFile(file, 'utf8');
        
        // 简单的 HTML 压缩：移除注释和多余空格
        htmlContent = htmlContent
          .replace(/<!--[\s\S]*?-->/g, '') // 移除注释
          .replace(/\s+/g, ' ') // 压缩多余空格
          .trim();

        await fs.writeFile(file, htmlContent);
        console.log(`✓ 已压缩: ${path.relative(targetDir, file)}`);
      } catch (error) {
        console.error(`处理 HTML 文件 ${file} 时出错:`, error);
      }
    }

    console.log(`✓ ${browserName} 版本构建完成`);
  }

  // 构建 Chrome 版本
  await buildForBrowser('chrome', 'manifests/manifest_v3.json');
  
  // 构建 Firefox 版本  
  await buildForBrowser('firefox', 'manifests/manifest_v2.json');

  console.log('所有版本构建完成！');
  console.log('请分发 dist/chrome 或 dist/firefox 文件夹给用户。');
}

// 辅助函数：递归查找指定扩展名的文件
async function findFiles(dir, extension) {
  const files = [];
  
  async function scanDirectory(currentDir) {
    const items = await fs.readdir(currentDir);
    
    for (const item of items) {
      const fullPath = path.join(currentDir, item);
      const stat = await fs.stat(fullPath);
      
      if (stat.isDirectory()) {
        await scanDirectory(fullPath);
      } else if (path.extname(item) === extension) {
        files.push(fullPath);
      }
    }
  }
  
  await scanDirectory(dir);
  return files;
}

// 执行构建
build().catch(console.error);