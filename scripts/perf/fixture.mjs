// Small, loopback-only PostgREST double. Unknown routes fail rather than
// forwarding to a real project. Activity, Feed and learning progress RPCs execute real SQL.
import {PGlite} from '@electric-sql/pglite';
import {createServer} from 'node:http';
import {readFileSync, existsSync} from 'node:fs';
import {once} from 'node:events';
import {category,installFeeds,seedFeeds} from '../support/feeds.mjs';
import {installDashboard,dashboardTables} from '../support/dashboard.mjs';
import {dashboardRequest,seedDashboard} from './dashboard.mjs';
import {installProgress,seedProgress} from '../support/progress.mjs';

const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const owner = uuid(1);
export const course = uuid(2);

const rows = (n, fn) => Array.from({length:n}, (_, i) => fn(i+1));
const cap = 1000;
const student = n => uuid(n+10000);
const stamp = '2026-01-01T00:00:00Z';

export async function fixture(dir, db = new PGlite()) {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create table activities(id uuid primary key, user_id uuid not null,
      sort_number integer, title text, created_at timestamptz default '2026-01-01');
  `);
  const migration = dir + '/migration/sql/004_activity_order.sql';
  if (existsSync(migration)) await db.exec(readFileSync(migration, 'utf8'));
  const progressSQL = existsSync(dir+'/migration/sql/005_learning_progress.sql');
  if (progressSQL) await installProgress(db,dir);
  const feedPages = existsSync(dir+'/migration/sql/007_feed_pages.sql');
  await installFeeds(db,dir);
  const dashboard=existsSync(dir+'/migration/sql/010_home_versions.sql');
  if (dashboard) await installDashboard(db,dir);
  let dashboardSeeded=false;
  let navigation;
  let feeds = [];
  const feedOrder = async () => (await db.query('select id,sort_number from feeds order by id')).rows;
  let students = 100;
  const counters = {requests:0, bytes:0, errors:0};
  const order = async () => (await db.query('select * from activities order by sort_number, id')).rows;
  const configure = {
    async activities(n) {
      await db.exec('truncate activities cascade');
      await db.query(`insert into activities(id,user_id,sort_number,title)
        select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,$1,i,'A-'||i
        from generate_series(1,$2::int) i`, [owner,n]);
    },
    async dashboard(n) {
      if (!dashboard && !dashboardSeeded) await dashboardTables(db);
      dashboardSeeded=true;
      await seedDashboard(db,owner,course,n);
      await this.activities(500);
      await db.exec("update activities set status='published' where sort_number%2=0");
    },
    async navigation(profile) {
      if (profile) await this.dashboard(100);
      navigation=profile;
    },
    async externalHome() {
      await db.exec("update home_configs set current_version=md5('2')::uuid");
    },
    async externalProgress() {
      await db.query(`insert into course_authorizations(course_id,user_id,status,created_at)
        values ($1,$2,'revoked',clock_timestamp())`,[course,student(1)]);
      await db.query(`insert into course_learning_progress(user_id,course_id,video_id,max_progress_percent,completed,last_viewed_at)
        values ($1,$2,$3,100,true,clock_timestamp())`,[student(2),course,uuid(51)]);
    },
    async images() {
      await this.feeds(30);
      await db.exec("update feeds set img_url='/images/p10/feed-'||sort_number||'.jpg'");
    },
    async imageLinks(urls) {
      await this.feeds(urls.length);
      for(const [index,url] of urls.entries())
        await db.query('update feeds set img_url=$1 where sort_number=$2',[url,index+1]);
    },
    async imageDashboard() {
      await this.dashboard(21);
      await db.exec(`
        alter table courses add column cover_image text;
        update courses set cover_image='/images/p10/product-1.jpg';
        update cases set user_avatar='/images/p10/avatar-1.jpg';
        update users set avatar_url='/images/p10/avatar-2.jpg';
      `);
    },
    async feeds(n) {
      await seedFeeds(db,n);
      feeds = rows(n, i => ({id:uuid(i+100),category_id:category,sort_number:i,
        feed_title:'F-'+i, prompt_top:'x'.repeat(128),status:true}));
      return feeds;
    },
    async progress(n) {
      dashboardSeeded=false;
      students = n;
      if (progressSQL) await seedProgress(db,course,owner,n);
    },
  };

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const q = url.searchParams;
    const table = url.pathname.replace(/^\/rest\/v1\//, '');
    const eq = key => q.get(key)?.slice(3);
    const single = req.headers.accept?.includes('vnd.pgrst.object');
    const send = (data, total) => {
      const json = JSON.stringify(single && Array.isArray(data) ? data[0] : data);
      if (total !== undefined) res.setHeader('Content-Range', '*/'+total);
      res.setHeader('Content-Type','application/json');
      if (req.method !== 'HEAD') counters.bytes += Buffer.byteLength(json);
      res.end(json);
    };
    if(navigation){
      await navigation.before(table,res);
      if (table==='chapters_category' || table==='course_chapters' || table==='courses'){
        return send(navigation.read(table,eq));
      }
    }
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : null;
    if (dashboard && req.method === 'POST' && await dashboardRequest(db,table,body,res,send)) return;
    if (req.method === 'POST' && table === 'rpc/course_learning_report') {
      try {
        const result = await db.query('select course_learning_report($1,$2,$3,$4,$5,$6,$7,$8) as report',
          [body.p_course_id,body.p_actor,body.p_app_id,body.p_allow_all,body.p_page,body.p_size,body.p_query,body.p_student_id]);
        return send(result.rows[0].report);
      } catch (error) {
        if (!['P0401','P0402','P0403','P0404'].includes(error.code)) throw error;
        res.statusCode = 400;
        return send({code:error.code,message:error.message});
      }
    }
    if (req.method === 'PATCH' && table === 'activities') {
      return send((await db.query('update activities set sort_number=$1 where id=$2 returning *',
        [body.sort_number,eq('id')])).rows);
    }
    if (req.method === 'POST' && table === 'rpc/save_activity_order') {
      const result = await db.query('select save_activity_order($1,$2,$3) as n',
        [body.p_actor,body.p_ids,JSON.stringify(body.p_expected)]);
      return send(result.rows[0].n);
    }
    if (req.method === 'POST' && table === 'rpc/append_feed') {
      const result = await db.query('select append_feed($1,$2,$3) as value',
        [body.p_category,body.p_feed_id,body.p_img_url]);
      return send(result.rows[0].value);
    }
    if (req.method === 'POST' && table === 'rpc/read_feed_page') {
      const result = await db.query('select read_feed_page($1,$2,$3,$4) as value',
        [body.p_view,body.p_category,body.p_offset,body.p_version]);
      return send(result.rows[0].value);
    }
    if (req.method === 'POST' && table === 'rpc/save_feed_order') {
      const result = await db.query('select save_feed_order($1,$2,$3,$4,$5,$6,$7,$8) as value',
        [body.p_actor,body.p_category,body.p_move,body.p_target,body.p_after,body.p_expected,
          body.p_updates ? JSON.stringify(body.p_updates) : null,body.p_repair]);
      return send(result.rows[0].value);
    }
    if (req.method === 'PATCH' && table === 'feeds') {
      return send((await db.query('update feeds set sort_number=$1 where id=$2 returning id',
        [body.sort_number,eq('id')])).rows);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw Error('unexpected write '+table);
    if (dashboardSeeded) {
      if (table==='cases') return send((await db.query(
        'select * from cases where target_user_id=$1 and ($2::uuid is null or id=$2) order by created_at desc limit 1000',
        [eq('target_user_id'),eq('id')??null])).rows);
      if (table==='courses') return send((await db.query(
        'select * from courses where user_id=$1 and ($2::uuid is null or course_id=$2) order by course_id',
        [eq('user_id')??owner,eq('course_id')??null])).rows);
      if (table==='course_authorizations') return send((await db.query(
        `select a.user_id,a.status,a.start_date,a.end_date,to_jsonb(u)-'create_time' as "user" from course_authorizations a
         join users u on u.user_id=a.user_id where a.course_id=$1 and u.app_id=$2 limit 1000`,
        [eq('course_id'),eq('user.app_id')])).rows);
      if (table==='home_configs') return send((await db.query('select * from home_configs where user_id=$1',[owner])).rows);
      if (table==='home_config_versions') return send((await db.query(
        'select * from home_config_versions where user_id=$1 and ($2::uuid is null or id=$2) order by created_at desc',
        [owner,eq('id')??null])).rows);
    }
    switch (table) {
      case 'product_tags': return send([]);
      case 'activities': return send((await order()).slice(0,cap));
      case 'feeds_category': return send([{id:category,feed_name:'Fixture',sort_number:1}]);
      case 'feeds': {
        const columns = q.get('select');
        if (columns === 'id,category_id') {
          const ids = q.get('id').slice(4,-1).split(',');
          return send((await db.query('select id,category_id from feeds where id=any($1::uuid[])',[ids])).rows);
        }
        if (columns === 'id,category_id,sort_number') {
          return send((await db.query('select id,category_id,sort_number from feeds where category_id=$1 order by sort_number,id limit 1000',[eq('category_id')])).rows);
        }
        if (q.has('id')) return send((await db.query('select * from feeds where id=$1 and category_id=$2',
          [eq('id'),eq('category_id')])).rows);
        const page = await db.query('select * from feeds order by sort_number,id limit $1 offset $2',
          [Math.min(cap,Number(q.get('limit') || cap)),Number(q.get('offset'))]);
        return send(page.rows,feeds.length);
      }
      case 'cases': return send(rows(cap,i => ({id:uuid(i),title:'Case '+i,
        target_user_id:owner,content_html:'x'.repeat(256),created_at:stamp})));
      case 'courses': return send([{course_id:course,user_id:owner,title:'Fixture',created_at:stamp}]);
      case 'chapters_category': return send([]);
      case 'course_chapters': return send(rows(100,i => ({id:uuid(i),title:'Chapter '+i,chapter_number:i})));
      case 'course_authorizations': return send(rows(Math.min(students,cap),i => ({
        user_id:student(i),status:'active',user:{user_id:student(i),user_name:'S-'+i,app_id:'demo'}})));
      case 'users':
        if (q.has('user_id') && eq('user_id') === owner) {
          if (q.get('select')?.includes('user_name')) return send([{user_id:owner,user_name:'Test owner',app_id:'demo'}]);
          return send([{app_id:'demo'}]);
        }
        return send(rows(Math.min(students,cap,Number(q.get('limit') || cap)),i => ({
          user_id:student(i),user_name:'S-'+i})));
      case 'course_learning_progress': {
        // Generate the prefix actually returned by a capped service. All students
        // watched the first 50 videos to completion out of 100, i.e. 50% each.
        return send(rows(Math.min(cap,students*50),i => ({
          user_id:student(Math.ceil(i/50)),video_id:uuid((i-1)%50+1),
          completed:true,max_progress_percent:100,last_viewed_at:stamp})));
      }
      case 'home_configs': return send([{id:uuid(1),user_id:owner,current_version:uuid(2)}]);
      case 'home_config_versions': return send([{id:uuid(2),hero:{},created_at:stamp}]);
      default: throw Error('unexpected read '+table);
    }
  }
  const server = createServer({maxHeaderSize:128*1024}, (req,res) => {
    counters.requests++;
    handle(req,res).catch(err => {
      console.error('Fixture failed:',err.message);
      counters.errors++;
      res.writeHead(500).end('{}');
    });
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {url:'http://127.0.0.1:'+server.address().port, configure, counters, order, progressSQL, dashboard, feedOrder, feedPages,
    async close() {server.close(); server.closeAllConnections(); await db.close();}};
}
