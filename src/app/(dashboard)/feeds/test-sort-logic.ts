// 测试脚本：验证拖拽排序的序号计算逻辑

// 定义Feed数据类型
interface TestFeed {
  id: string;
  category_id: string;
  sort_number: number;
  title: string;
}

// 模拟拖拽排序的序号计算逻辑
function simulateDragAndDropSorting(
  originalFeeds: TestFeed[],
  draggedId: string,
  targetId: string,
  dragPosition: 'before' | 'after'
): TestFeed[] {
  // 获取同一分类的所有feed
  const draggedFeed = originalFeeds.find(feed => feed.id === draggedId);
  if (!draggedFeed) {
    throw new Error('找不到拖拽项');
  }
  
  const categoryId = draggedFeed.category_id;
  const categoryFeeds = originalFeeds.filter(feed => feed.category_id === categoryId);
  
  // 计算拖拽索引和目标索引
  const draggedIndex = categoryFeeds.findIndex(feed => feed.id === draggedId);
  const targetIndex = categoryFeeds.findIndex(feed => feed.id === targetId);
  
  if (draggedIndex === -1 || targetIndex === -1) {
    throw new Error('找不到拖拽或目标项');
  }
  
  // 创建新的feed数组
  const updatedCategoryFeeds = [...categoryFeeds];
  const [removedFeed] = updatedCategoryFeeds.splice(draggedIndex, 1);
  
  // 根据拖拽位置插入
  const insertIndex = dragPosition === 'before' ? targetIndex : targetIndex + 1;
  updatedCategoryFeeds.splice(insertIndex, 0, removedFeed);
  
  // 重新计算sort_number - 完整重新计算
  const feedsToUpdate = updatedCategoryFeeds.map((feed, index) => ({
    ...feed,
    sort_number: index + 1
  }));
  
  // 更新所有feed
  const updatedFeeds = originalFeeds.map(feed => {
    if (feed.category_id === categoryId) {
      const updatedFeed = feedsToUpdate.find(f => f.id === feed.id);
      return updatedFeed || feed;
    }
    return feed;
  });
  
  return updatedFeeds;
}

// 验证序号的唯一性和连续性
function validateSortNumbers(feeds: TestFeed[], categoryId?: string): boolean {
  const targetFeeds = categoryId 
    ? feeds.filter(feed => feed.category_id === categoryId)
    : feeds;
  
  // 提取sort_number
  const sortNumbers = targetFeeds.map(feed => feed.sort_number);
  
  // 验证唯一性
  const uniqueSortNumbers = new Set(sortNumbers);
  const isUnique = uniqueSortNumbers.size === sortNumbers.length;
  
  // 验证连续性
  const sortedNumbers = [...sortNumbers].sort((a, b) => a - b);
  const isContinuous = sortedNumbers.every((num, index) => num === index + 1);
  
  return isUnique && isContinuous;
}

// 测试场景1：向上拖拽（从位置5到位置2）
console.log('=== 测试场景1：向上拖拽（从位置5到位置2） ===');
const initialFeeds1: TestFeed[] = [
  { id: '1', category_id: 'cat1', sort_number: 1, title: 'Feed 1' },
  { id: '2', category_id: 'cat1', sort_number: 2, title: 'Feed 2' },
  { id: '3', category_id: 'cat1', sort_number: 3, title: 'Feed 3' },
  { id: '4', category_id: 'cat1', sort_number: 4, title: 'Feed 4' },
  { id: '5', category_id: 'cat1', sort_number: 5, title: 'Feed 5' }
];

const result1 = simulateDragAndDropSorting(initialFeeds1, '5', '2', 'before');
console.log('初始序号:', initialFeeds1.map(f => f.sort_number));
console.log('结果序号:', result1.map(f => f.sort_number));
console.log('验证结果:', validateSortNumbers(result1, 'cat1') ? '✅ 通过' : '❌ 失败');
console.log('');

// 测试场景2：向下拖拽（从位置2到位置5）
console.log('=== 测试场景2：向下拖拽（从位置2到位置5） ===');
const initialFeeds2: TestFeed[] = [
  { id: '1', category_id: 'cat1', sort_number: 1, title: 'Feed 1' },
  { id: '2', category_id: 'cat1', sort_number: 2, title: 'Feed 2' },
  { id: '3', category_id: 'cat1', sort_number: 3, title: 'Feed 3' },
  { id: '4', category_id: 'cat1', sort_number: 4, title: 'Feed 4' },
  { id: '5', category_id: 'cat1', sort_number: 5, title: 'Feed 5' }
];

const result2 = simulateDragAndDropSorting(initialFeeds2, '2', '5', 'after');
console.log('初始序号:', initialFeeds2.map(f => f.sort_number));
console.log('结果序号:', result2.map(f => f.sort_number));
console.log('验证结果:', validateSortNumbers(result2, 'cat1') ? '✅ 通过' : '❌ 失败');
console.log('');

// 测试场景3：拖拽到第一个位置
console.log('=== 测试场景3：拖拽到第一个位置 ===');
const initialFeeds3: TestFeed[] = [
  { id: '1', category_id: 'cat1', sort_number: 1, title: 'Feed 1' },
  { id: '2', category_id: 'cat1', sort_number: 2, title: 'Feed 2' },
  { id: '3', category_id: 'cat1', sort_number: 3, title: 'Feed 3' }
];

const result3 = simulateDragAndDropSorting(initialFeeds3, '3', '1', 'before');
console.log('初始序号:', initialFeeds3.map(f => f.sort_number));
console.log('结果序号:', result3.map(f => f.sort_number));
console.log('验证结果:', validateSortNumbers(result3, 'cat1') ? '✅ 通过' : '❌ 失败');
console.log('');

// 测试场景4：拖拽到最后一个位置
console.log('=== 测试场景4：拖拽到最后一个位置 ===');
const initialFeeds4: TestFeed[] = [
  { id: '1', category_id: 'cat1', sort_number: 1, title: 'Feed 1' },
  { id: '2', category_id: 'cat1', sort_number: 2, title: 'Feed 2' },
  { id: '3', category_id: 'cat1', sort_number: 3, title: 'Feed 3' }
];

const result4 = simulateDragAndDropSorting(initialFeeds4, '1', '3', 'after');
console.log('初始序号:', initialFeeds4.map(f => f.sort_number));
console.log('结果序号:', result4.map(f => f.sort_number));
console.log('验证结果:', validateSortNumbers(result4, 'cat1') ? '✅ 通过' : '❌ 失败');
console.log('');

// 测试场景5：多分类场景
console.log('=== 测试场景5：多分类场景 ===');
const initialFeeds5: TestFeed[] = [
  { id: '1', category_id: 'cat1', sort_number: 1, title: 'Feed 1' },
  { id: '2', category_id: 'cat1', sort_number: 2, title: 'Feed 2' },
  { id: '3', category_id: 'cat2', sort_number: 1, title: 'Feed 3' },
  { id: '4', category_id: 'cat2', sort_number: 2, title: 'Feed 4' }
];

const result5 = simulateDragAndDropSorting(initialFeeds5, '2', '1', 'before');
console.log('初始序号:', initialFeeds5.map(f => `${f.sort_number}(cat${f.category_id})`));
console.log('结果序号:', result5.map(f => `${f.sort_number}(cat${f.category_id})`));
console.log('cat1验证结果:', validateSortNumbers(result5, 'cat1') ? '✅ 通过' : '❌ 失败');
console.log('cat2验证结果:', validateSortNumbers(result5, 'cat2') ? '✅ 通过' : '❌ 失败');
console.log('');

// 测试场景6：连续拖拽测试
console.log('=== 测试场景6：连续拖拽测试 ===');
let testFeeds6: TestFeed[] = [
  { id: '1', category_id: 'cat1', sort_number: 1, title: 'Feed 1' },
  { id: '2', category_id: 'cat1', sort_number: 2, title: 'Feed 2' },
  { id: '3', category_id: 'cat1', sort_number: 3, title: 'Feed 3' },
  { id: '4', category_id: 'cat1', sort_number: 4, title: 'Feed 4' },
  { id: '5', category_id: 'cat1', sort_number: 5, title: 'Feed 5' }
];

// 第一次拖拽：5 → 2 before
console.log('第一次拖拽：5 → 2 before');
testFeeds6 = simulateDragAndDropSorting(testFeeds6, '5', '2', 'before');
console.log('结果序号:', testFeeds6.map(f => f.sort_number));
console.log('验证结果:', validateSortNumbers(testFeeds6, 'cat1') ? '✅ 通过' : '❌ 失败');

// 第二次拖拽：1 → 5 after
console.log('第二次拖拽：1 → 5 after');
testFeeds6 = simulateDragAndDropSorting(testFeeds6, '1', '5', 'after');
console.log('结果序号:', testFeeds6.map(f => f.sort_number));
console.log('验证结果:', validateSortNumbers(testFeeds6, 'cat1') ? '✅ 通过' : '❌ 失败');

console.log('\n=== 所有测试完成 ===');
