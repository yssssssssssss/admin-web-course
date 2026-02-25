#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
腾讯云点播视频上传、转码和获取转码后URL的测试脚本
基于: https://cloud.tencent.com/document/product/266/32319
"""

import os
import sys
import time

# 检查并导入依赖包，提供清晰的错误提示
try:
    from qcloud_vod.model import VodUploadRequest
except ImportError as e:
    print("❌ 错误：缺少依赖包 qcloud_vod (vod-python-sdk)")
    print("")
    print("解决方法：")
    print("1. 激活虚拟环境：")
    print("   cd admin-web")
    print("   source venv/bin/activate")
    print("")
    print("2. 或安装依赖包：")
    print("   pip install vod-python-sdk tencentcloud-sdk-python")
    print("")
    print("3. 或使用运行脚本：")
    print("   ./run_test.sh")
    print("")
    print(f"当前Python路径: {sys.executable}")
    print(f"错误详情: {e}")
    sys.exit(1)

try:
    from tencentcloud.common import credential
    from tencentcloud.common.profile.client_profile import ClientProfile
    from tencentcloud.vod.v20180717 import vod_client, models
except ImportError as e:
    print("❌ 错误：缺少依赖包 tencentcloud (tencentcloud-sdk-python)")
    print("")
    print("解决方法：")
    print("   pip install tencentcloud-sdk-python")
    print("")
    print(f"当前Python路径: {sys.executable}")
    print(f"错误详情: {e}")
    sys.exit(1)

# 配置密钥和区域（必须使用环境变量；严禁把密钥写入代码库）
SECRET_ID = os.getenv("TENCENT_SECRET_ID") or ""
SECRET_KEY = os.getenv("TENCENT_SECRET_KEY") or ""
REGION = os.getenv("TENCENT_REGION") or "ap-guangzhou"
PROCEDURE_NAME = os.getenv("TENCENT_PROCEDURE_NAME") or "LongVideoPreset"  # 任务流名称（可选）
SUB_APP_ID = os.getenv("TENCENT_SUB_APP_ID") or ""  # 应用ID（可选）

if not SECRET_ID or not SECRET_KEY:
    print("❌ 错误：请设置环境变量 TENCENT_SECRET_ID 和 TENCENT_SECRET_KEY")
    print("   或在代码中临时填写（仅用于测试，不要提交到代码库）")
    exit(1)


def upload_video(local_file_path, procedure_name=None):
    """
    上传视频到腾讯云点播
    
    参数:
        local_file_path: 本地视频文件路径
        procedure_name: 任务流名称（如果指定，上传后会自动触发转码）
    
    返回:
        file_id: 视频文件ID
        media_url: 上传后的媒体URL（源文件URL）
    """
    print(f"\n📤 开始上传视频: {local_file_path}")
    
    # 初始化上传客户端
    client = VodUploadClient(SECRET_ID, SECRET_KEY)
    
    # 构造上传请求
    request = VodUploadRequest()
    request.MediaFilePath = local_file_path
    
    # 如果指定了任务流，上传后会自动触发转码
    if procedure_name:
        request.Procedure = procedure_name
        print(f"   已指定任务流: {procedure_name}（上传后会自动触发转码）")
    
    # 如果指定了应用ID
    if SUB_APP_ID:
        request.SubAppId = int(SUB_APP_ID)
        print(f"   应用ID: {SUB_APP_ID}")
    
    try:
        response = client.upload(REGION, request)
        
        print(f"✅ 上传成功！")
        print(f"   FileId: {response.FileId}")
        print(f"   源文件URL: {response.MediaUrl}")
        
        if hasattr(response, 'CoverUrl') and response.CoverUrl:
            print(f"   封面URL: {response.CoverUrl}")
        
        return response.FileId, response.MediaUrl
    except Exception as err:
        print(f"❌ 上传失败: {err}")
        raise


def start_transcode(file_id, procedure_name=None):
    """
    手动触发转码任务流（如果上传时没有指定任务流）
    
    参数:
        file_id: 视频文件ID
        procedure_name: 任务流名称（可选，如果不指定则使用默认转码模板）
    
    返回:
        task_id: 转码任务ID
    """
    print(f"\n🔄 开始触发转码任务流...")
    
    cred = credential.Credential(SECRET_ID, SECRET_KEY)
    client = vod_client.VodClient(cred, REGION)

    # 使用任务流方式转码（推荐）
    if procedure_name:
        try:
            req.FileId = file_id
            req.ProcedureName = procedure_name
            if SUB_APP_ID:
                req.SubAppId = int(SUB_APP_ID)
            
            resp = client.ProcessMediaByProcedure(req)
            print(f"✅ 转码任务已发起（使用任务流: {procedure_name}）")
            print(f"   任务ID: {resp.TaskId}")
            return resp.TaskId
        except Exception as err:
            print(f"❌ 使用任务流转码失败: {err}")
            print("   尝试使用默认转码模板...")
    else:
        print("   未指定任务流名称，使用默认转码模板...")
    
    # 如果没有任务流或任务流失败，使用默认转码模板
    try:
        req = models.ProcessMediaRequest()
        req.FileId = file_id
        if SUB_APP_ID:
            req.SubAppId = int(SUB_APP_ID)
        
        # 使用默认转码模板（自适应码流 - 自动生成多清晰度HLS）
        # Definition值参考：https://cloud.tencent.com/document/product/266/33476
        req.MediaProcessTask = models.MediaProcessTaskInput(
        TranscodeTaskSet=[
                # 使用自适应码流模板（推荐，会自动生成HLS）
            models.TranscodeTaskInput(Definition=100020),  # 540P
                models.TranscodeTaskInput(Definition=100030),  # 720P
                # 如果需要更高清晰度，可以添加更多模板
                # models.TranscodeTaskInput(Definition=100040),  # 1080P
        ]
        )
        
        resp = client.ProcessMedia(req)
        print(f"✅ 转码任务已发起（使用默认转码模板）")
        print(f"   任务ID: {resp.TaskId}")
        print(f"   提示：如需使用任务流自动转码，请在环境变量中设置 TENCENT_PROCEDURE_NAME")
        return resp.TaskId
    except Exception as err:
        print(f"❌ 触发转码失败: {err}")
        print(f"   错误信息: {str(err)}")
        print(f"   提示：")
        print(f"   1. 检查腾讯云密钥是否正确")
        print(f"   2. 检查 FileId 是否存在: {file_id}")
        print(f"   3. 检查是否在控制台创建了转码模板")
        raise


def get_task_detail(task_id):
    """
    通过任务ID查询任务详情（使用 DescribeTaskDetail API）
    文档：https://cloud.tencent.com/document/product/266/33431
    
    参数:
        task_id: 转码任务ID
    
    返回:
        task_detail: 任务详情对象，包含转码结果URL
    """
    try:
        client = vod_client.VodClient(cred, REGION)
        
        req = models.DescribeTaskDetailRequest()
        req.TaskId = task_id
        if SUB_APP_ID:
            req.SubAppId = int(SUB_APP_ID)
        
        resp = client.DescribeTaskDetail(req)
        return resp
    except Exception as err:
        print(f"   [调试] 查询任务详情失败: {err}")
        return None


def extract_url_from_task_detail(task_detail):
    """
    从任务详情中提取转码后的URL
    
    参数:
        task_detail: DescribeTaskDetail 返回的任务详情对象
    
    返回:
        media_url: 转码后的播放URL（优先HLS）
        media_info: 媒体信息字典
    """
    hls_url = ""
    mp4_url = ""
    cover_url = ""
    duration = None
    
    if not task_detail:
        return "", {}
    
    # 根据文档，任务详情可能包含多种任务类型
    # 1. 检查 ProcedureTask（任务流任务）
    if hasattr(task_detail, 'ProcedureTask') and task_detail.ProcedureTask:
        proc_task = task_detail.ProcedureTask
        
        # 检查状态
        status = getattr(proc_task, 'Status', None) or getattr(proc_task, 'status', None)
        print(f"   [任务详情] 任务流状态: {status}")
        
        # 从 MediaProcessResultSet 中提取结果
        if hasattr(proc_task, 'MediaProcessResultSet') and proc_task.MediaProcessResultSet:
            for result in proc_task.MediaProcessResultSet:
                result_type = getattr(result, 'Type', None) or getattr(result, 'type', None)
                
                # 检查自适应码流任务（AdaptiveDynamicStreaming）
                if result_type == 'AdaptiveDynamicStreaming':
                    task_obj = getattr(result, 'AdaptiveDynamicStreamingTask', None)
                    if task_obj:
                        task_status = getattr(task_obj, 'Status', None) or getattr(task_obj, 'status', None)
                        if task_status == 'SUCCESS':
                            output = getattr(task_obj, 'Output', None)
                            if output:
                                url = (getattr(output, 'Url', None) or 
                                       getattr(output, 'url', None) or
                                       getattr(output, 'URL', None))
                                package = (getattr(output, 'Package', None) or 
                                          getattr(output, 'package', None))
                                if url:
                                    url_str = str(url)
                                    if package == 'hls' or url_str.lower().endswith('.m3u8'):
                                        hls_url = url_str
                                        print(f"   [任务详情] ✅ 从自适应码流任务获取到HLS URL: {hls_url[:80]}...")
                                    elif package == 'dash' or url_str.lower().endswith('.mpd'):
                                        if not hls_url:
                                            print(f"   [任务详情] 从自适应码流任务获取到DASH URL: {url_str[:80]}...")
                
                # 检查普通转码任务（Transcode）
                elif result_type == 'Transcode':
                    task_obj = getattr(result, 'TranscodeTask', None)
                    if task_obj:
                        task_status = getattr(task_obj, 'Status', None) or getattr(task_obj, 'status', None)
                        if task_status == 'SUCCESS':
                            output = getattr(task_obj, 'Output', None)
                            if output:
                                url = (getattr(output, 'Url', None) or 
                                       getattr(output, 'url', None) or
                                       getattr(output, 'URL', None))
                                if url:
                                    url_str = str(url)
                                    if url_str.lower().endswith('.m3u8'):
                                        hls_url = hls_url or url_str
                                    elif url_str.lower().endswith('.mp4'):
                                        mp4_url = mp4_url or url_str
                                        print(f"   [任务详情] ✅ 从转码任务获取到MP4 URL: {mp4_url[:80]}...")
    
    # 2. 检查 AdaptiveDynamicStreamingTask（直接的自适应码流任务）
    if hasattr(task_detail, 'AdaptiveDynamicStreamingTask') and task_detail.AdaptiveDynamicStreamingTask:
        task_obj = task_detail.AdaptiveDynamicStreamingTask
        task_status = getattr(task_obj, 'Status', None) or getattr(task_obj, 'status', None)
        if task_status == 'SUCCESS':
            output = getattr(task_obj, 'Output', None)
            if output:
                url = (getattr(output, 'Url', None) or 
                       getattr(output, 'url', None) or
                       getattr(output, 'URL', None))
                if url:
                    url_str = str(url)
                    if url_str.lower().endswith('.m3u8'):
                        hls_url = url_str
                        print(f"   [任务详情] ✅ 从自适应码流任务获取到HLS URL: {hls_url[:80]}...")
    
    # 3. 检查 TranscodeTask（直接的转码任务）
    if hasattr(task_detail, 'TranscodeTask') and task_detail.TranscodeTask:
        task_obj = task_detail.TranscodeTask
        task_status = getattr(task_obj, 'Status', None) or getattr(task_obj, 'status', None)
        if task_status == 'SUCCESS':
            output = getattr(task_obj, 'Output', None)
            if output:
                url = (getattr(output, 'Url', None) or 
                       getattr(output, 'url', None) or
                       getattr(output, 'URL', None))
                if url:
                    url_str = str(url)
                    if url_str.lower().endswith('.m3u8'):
                        hls_url = hls_url or url_str
                    elif url_str.lower().endswith('.mp4'):
                        mp4_url = mp4_url or url_str
    
    media_url = hls_url or mp4_url
    
    return media_url, {
        'file_id': '',
        'media_url': media_url,
        'cover_url': cover_url,
        'duration': duration,
        'format': 'hls' if hls_url else 'mp4' if mp4_url else 'unknown'
    }


def get_transcoded_url(file_id, task_id=None, max_wait_seconds=30, check_interval=5):
    """
    获取转码后的视频URL
    
    参数:
        file_id: 视频文件ID
        task_id: 转码任务ID（可选，如果提供则优先通过任务查询）
        max_wait_seconds: 最大等待时间（秒）
        check_interval: 检查间隔（秒）
    
    返回:
        media_url: 转码后的播放URL（优先返回HLS格式）
        media_info: 媒体信息字典
    """
    print(f"\n🔍 获取转码后的视频URL...")
    
    # 如果提供了任务ID，优先通过 DescribeTaskDetail 查询任务状态
    # 文档：https://cloud.tencent.com/document/product/266/33431
    if task_id:
        print(f"   [策略] 使用任务详情查询（TaskId: {task_id}）")
        
        start_time = time.time()
        attempt = 0
        
        while time.time() - start_time < max_wait_seconds:
            attempt += 1
            
            try:
                task_detail = get_task_detail(task_id)
                
                if task_detail:
                    # 提取URL
                    media_url, media_info = extract_url_from_task_detail(task_detail)
                    
                    if media_url:
                        # 检查任务是否完成
                        is_complete = False
                        
                        # 检查 ProcedureTask 状态
                        if hasattr(task_detail, 'ProcedureTask') and task_detail.ProcedureTask:
                            status = getattr(task_detail.ProcedureTask, 'Status', None) or \
                                    getattr(task_detail.ProcedureTask, 'status', None)
                            if status in ('FINISH', 'SUCCESS'):
                                is_complete = True
                                print(f"✅ [尝试 {attempt}] 任务流已完成，获取到转码后的播放地址")
                                return media_url, media_info
                        
                        # 检查独立任务状态
                        if hasattr(task_detail, 'AdaptiveDynamicStreamingTask') and task_detail.AdaptiveDynamicStreamingTask:
                            status = getattr(task_detail.AdaptiveDynamicStreamingTask, 'Status', None)
                            if status == 'SUCCESS':
                                is_complete = True
                                print(f"✅ [尝试 {attempt}] 自适应码流任务已完成，获取到播放地址")
                                return media_url, media_info
                        
                        if hasattr(task_detail, 'TranscodeTask') and task_detail.TranscodeTask:
                            status = getattr(task_detail.TranscodeTask, 'Status', None)
                            if status == 'SUCCESS':
                                is_complete = True
                                print(f"✅ [尝试 {attempt}] 转码任务已完成，获取到播放地址")
                                return media_url, media_info
                        
                        if media_url and not is_complete:
                            print(f"   [尝试 {attempt}] 已找到URL但任务状态未完成: {media_url[:60]}...")
                    else:
                        # 检查任务状态
                        proc_task = getattr(task_detail, 'ProcedureTask', None)
                        if proc_task:
                            status = getattr(proc_task, 'Status', None) or getattr(proc_task, 'status', None)
                            elapsed = int(time.time() - start_time)
                            remaining = max_wait_seconds - elapsed
                            print(f"   [尝试 {attempt}] 任务状态: {status}（已等待 {elapsed}秒，剩余 {remaining}秒）...")
                        
            except Exception as err:
                print(f"   [尝试 {attempt}] 查询任务详情失败: {err}")
            
            time.sleep(check_interval)
        
        print(f"⚠️  通过任务查询超时，尝试从媒体信息获取...")
        # 超时后继续尝试从媒体信息获取
    
    # 备用方案：通过 DescribeMediaInfos 查询媒体信息
    print(f"   [策略] 使用媒体信息查询（FileId: {file_id}）")
    
    cred = credential.Credential(SECRET_ID, SECRET_KEY)
    client = vod_client.VodClient(cred, REGION)

    start_time = time.time()
    attempt = 0
    
    while time.time() - start_time < max_wait_seconds:
        attempt += 1
        
        try:
            req = models.DescribeMediaInfosRequest()
            req.FileIds = [file_id]
            req.Filters = ["basicInfo", "metaData", "transcodeInfo", "adaptiveDynamicStreamingInfo"]

            if SUB_APP_ID:
                req.SubAppId = int(SUB_APP_ID)

            resp = client.DescribeMediaInfos(req)
            
            if not resp.MediaInfoSet:
                print(f"   [尝试 {attempt}] 未找到媒体信息")
                time.sleep(check_interval)
                continue
            
            info = resp.MediaInfoSet[0]

            # 提取媒体信息
            basic = info.BasicInfo if hasattr(info, 'BasicInfo') else None
            transcode_info = info.TranscodeInfo if hasattr(info, 'TranscodeInfo') else None
            adaptive_info = info.AdaptiveDynamicStreamingInfo if hasattr(info, 'AdaptiveDynamicStreamingInfo') else None
            
            # 优先获取自适应码流（HLS）- 根据官方文档：https://cloud.tencent.com/document/product/266/34071
            hls_url = ""
            if adaptive_info:
                # 调试：输出自适应码流信息结构
                print(f"   [调试] 找到 AdaptiveDynamicStreamingInfo")
                adaptive_attrs = [attr for attr in dir(adaptive_info) if not attr.startswith('_')]
                print(f"   [调试] AdaptiveDynamicStreamingInfo 可用属性: {adaptive_attrs[:15]}...")
                
                if hasattr(adaptive_info, 'AdaptiveDynamicStreamingTaskSet'):
                    task_set = adaptive_info.AdaptiveDynamicStreamingTaskSet
                    if task_set:
                        print(f"   [调试] 找到 {len(task_set)} 个自适应码流任务")
                        
                        for idx, task in enumerate(task_set):
                            # 检查任务的状态（根据官方文档，Status应该为SUCCESS）
                            status = getattr(task, 'Status', None) or getattr(task, 'status', None) or getattr(task, 'State', None)
                            if status:
                                print(f"   [调试] 任务 {idx+1} 状态: {status}")
                            
                            # 尝试多种方式获取URL（兼容不同的数据结构）
                            url = None
                            
                            # 方式1：从 Output.Url 获取（官方文档标准格式）
                            # 文档：https://cloud.tencent.com/document/product/266/34071
                            # 路径：AdaptiveDynamicStreamingInfo.AdaptiveDynamicStreamingTaskSet[].Output.Url
                            if hasattr(task, 'Output') and task.Output:
                                output_obj = task.Output
                                # 尝试多种可能的属性名
                                url = (getattr(output_obj, 'Url', None) or 
                                       getattr(output_obj, 'url', None) or
                                       getattr(output_obj, 'URL', None))
                                if url:
                                    print(f"   [调试] 任务 {idx+1}: 从 Output.Url 获取到 URL: {url[:60]}...")
                                    
                                    # 调试：输出 Output 对象的所有属性
                                    if not url.lower().endswith('.m3u8'):
                                        print(f"   [调试] Output 对象属性: {[attr for attr in dir(output_obj) if not attr.startswith('_')]}")
                            
                            # 方式2：从任务本身的 OutputUrl 获取
                            if not url:
                                url = (getattr(task, 'OutputUrl', None) or 
                                       getattr(task, 'outputUrl', None) or
                                       getattr(task, 'OutputURL', None))
                                if url:
                                    print(f"   [调试] 任务 {idx+1}: 从任务.OutputUrl 获取到 URL: {url[:60]}...")
                            
                            # 方式3：尝试通过 Package 字段识别（HLS或DASH）
                            package = None
                            if hasattr(task, 'Output') and task.Output:
                                package = (getattr(task.Output, 'Package', None) or 
                                          getattr(task.Output, 'package', None))
                            if package:
                                print(f"   [调试] 任务 {idx+1} 打包格式: {package}")
                            
                            # 检查URL是否为HLS格式
                            if url:
                                url_str = str(url)
                                # 优先选择HLS格式（.m3u8）
                                if url_str.lower().endswith('.m3u8') or package == 'hls':
                                    hls_url = url_str
                                    print(f"   [调试] ✅ 找到HLS地址: {hls_url[:80]}...")
                                    break
                                elif url_str.lower().endswith('.mpd') or package == 'dash':
                                    # DASH格式作为备选
                                    if not hls_url:
                                        print(f"   [调试] 找到DASH地址: {url_str[:80]}...")
                                        # DASH也可以使用，但优先HLS
                                        hls_url = hls_url or url_str
                            else:
                                # 调试：输出任务对象的所有公开属性
                                task_attrs = [attr for attr in dir(task) if not attr.startswith('_')]
                                print(f"   [调试] 任务 {idx+1} 未找到URL，可用属性: {task_attrs[:10]}...")  # 只显示前10个
                
                    else:
                        print(f"   [调试] AdaptiveDynamicStreamingTaskSet 存在但为空")
                else:
                    print(f"   [调试] 未找到 AdaptiveDynamicStreamingTaskSet 属性")
                    # 尝试其他可能的属性名
                    for attr_name in ['TaskSet', 'taskSet', 'Tasks', 'tasks', 'AdaptiveDynamicStreamingSet']:
                        if hasattr(adaptive_info, attr_name):
                            alt_task_set = getattr(adaptive_info, attr_name)
                            print(f"   [调试] 找到替代属性 {attr_name}: {type(alt_task_set)}")
                            if alt_task_set:
                                print(f"   [调试] {attr_name} 内容数量: {len(alt_task_set) if hasattr(alt_task_set, '__len__') else 'N/A'}")
                
                # 如果还是没有找到，尝试直接访问属性
                if not hls_url:
                    # 尝试直接从 adaptive_info 获取
                    for attr_name in ['Url', 'url', 'URL', 'PlayUrl', 'playUrl', 'OutputUrl', 'outputUrl']:
                        direct_url = getattr(adaptive_info, attr_name, None)
                        if direct_url:
                            url_str = str(direct_url)
                            if url_str.lower().endswith('.m3u8') or '.m3u8' in url_str.lower():
                                hls_url = url_str
                                print(f"   [调试] 从 adaptive_info.{attr_name} 获取到 HLS URL: {hls_url[:80]}...")
                break

            # 获取普通转码任务的结果
            mp4_url = ""
            if transcode_info:
                transcode_set = getattr(transcode_info, 'TranscodeSet', None) or \
                               getattr(transcode_info, 'TranscodeTaskSet', None) or []
                
                for item in transcode_set:
                    output = getattr(item, 'Output', None)
                    url = getattr(item, 'Url', '') or (getattr(output, 'Url', '') if output else '')
                    
                    if not url:
                        continue
                    
                    container = getattr(item, 'Container', '') or \
                               (getattr(output, 'Container', '') if output else '') or \
                               (getattr(output, 'Type', '') if output else '')
                    container = container.lower()
                    
                    if url.lower().endswith('.m3u8') or container in ('m3u8', 'hls'):
                        hls_url = hls_url or url
                    elif url.lower().endswith('.mp4') or container == 'mp4':
                        mp4_url = mp4_url or url
            
            # 优先返回HLS，其次MP4，最后是原始URL
            media_url = hls_url or mp4_url
            if not media_url and basic:
                media_url = getattr(basic, 'PlayUrl', '') or getattr(basic, 'MediaUrl', '')
            
            # 获取封面和时长
            cover_url = getattr(basic, 'CoverUrl', '') if basic else ''
            duration = None
            if hasattr(info, 'MetaData') and info.MetaData:
                duration = getattr(info.MetaData, 'Duration', None)
            
            # 判断是否已转码完成
            is_hls = media_url and (media_url.lower().endswith('.m3u8') or '.m3u8' in media_url.lower())
            basic_media_url = getattr(basic, 'MediaUrl', '') if basic else ''
            is_transcoded = is_hls or (media_url and media_url.lower().endswith('.mp4') and media_url != basic_media_url)
            
            # 调试：输出当前获取到的URL信息
            if attempt <= 3 or is_hls or is_transcoded:  # 前3次或找到转码后的URL时输出调试信息
                print(f"   [调试] 当前URL类型检查:")
                print(f"      media_url: {media_url[:80] if media_url else 'None'}...")
                print(f"      hls_url: {hls_url[:80] if hls_url else 'None'}...")
                print(f"      mp4_url: {mp4_url[:80] if mp4_url else 'None'}...")
                print(f"      basic_media_url: {basic_media_url[:80] if basic_media_url else 'None'}...")
                print(f"      is_hls: {is_hls}, is_transcoded: {is_transcoded}")
            
            if is_hls:
                print(f"✅ [尝试 {attempt}] 已获取转码后的HLS播放地址")
                print(f"   URL: {media_url[:80]}...")
                if cover_url:
                    print(f"   封面: {cover_url}")
                if duration:
                    print(f"   时长: {duration:.2f}秒")
                return media_url, {
                    'file_id': file_id,
                    'media_url': media_url,
                    'cover_url': cover_url,
                    'duration': duration,
                    'format': 'hls' if is_hls else 'mp4' if mp4_url else 'original'
                }
            elif is_transcoded:
                print(f"✅ [尝试 {attempt}] 已获取转码后的MP4播放地址")
                print(f"   URL: {media_url[:80]}...")
                return media_url, {
                    'file_id': file_id,
                    'media_url': media_url,
                    'cover_url': cover_url,
                    'duration': duration,
                    'format': 'mp4'
                }
            else:
                elapsed = int(time.time() - start_time)
                remaining = max_wait_seconds - elapsed
                print(f"   [尝试 {attempt}] 转码中，当前URL为原始文件（已等待 {elapsed}秒，剩余 {remaining}秒）...")
        
        except Exception as err:
            print(f"   [尝试 {attempt}] 获取媒体信息失败: {err}")
        
        time.sleep(check_interval)
    
    # 超时后返回最后一次获取的结果
    print(f"⚠️  等待超时（{max_wait_seconds}秒），返回最后获取的URL")
    return media_url if 'media_url' in locals() else "", {
        'file_id': file_id,
        'media_url': media_url if 'media_url' in locals() else "",
        'format': 'unknown'
    }


def main():
    """
    主函数：上传视频 -> 转码 -> 获取转码后URL
    """
    # 配置参数
    video_file_path = "/Users/heyunshen/Downloads/0D2aHJ3eApYA.mov"  # 替换为实际文件路径
    procedure_name = PROCEDURE_NAME or None  # 任务流名称（可选）
    
    if not os.path.exists(video_file_path):
        print(f"❌ 错误：视频文件不存在: {video_file_path}")
        print("   请修改代码中的 video_file_path 变量为实际的视频文件路径")
        return
    
    try:
        file_id, source_url = upload_video(video_file_path, procedure_name)
        
        # 步骤2：如果上传时没有指定任务流，手动触发转码
        if not procedure_name:
            try:
                if not task_id:
                    print("\n⚠️  提示：未触发转码任务")
                    print("   如果需要在控制台手动转码，请使用以下FileId:")
                    print(f"   FileId: {file_id}")
                    return
            except Exception as err:
                print(f"\n⚠️  转码触发失败，但将继续尝试获取URL: {err}")
                print("   如果视频之前已转码过，仍可能获取到转码后的URL")
                # 继续执行，尝试获取可能已经存在的转码结果
        
        # 步骤3：等待转码完成并获取转码后的URL
        print(f"\n⏳ 等待转码完成...")
        # 如果有任务ID，优先通过任务详情查询
        transcoded_url, media_info = get_transcoded_url(file_id, task_id=task_id if 'task_id' in locals() else None, max_wait_seconds=180, check_interval=5)
        
        # 步骤4：输出结果
        print(f"\n{'='*60}")
        print(f"📊 最终结果:")
        print(f"{'='*60}")
        print(f"FileId: {file_id}")
        print(f"源文件URL: {source_url}")
        print(f"转码后URL: {transcoded_url or '未获取到'}")
        if media_info.get('cover_url'):
            print(f"封面URL: {media_info['cover_url']}")
        if media_info.get('duration'):
            print(f"视频时长: {media_info['duration']:.2f}秒")
        print(f"格式: {media_info.get('format', 'unknown')}")
        print(f"{'='*60}")
        
        if transcoded_url:
            if transcoded_url.endswith('.m3u8'):
                print("✅ 成功获取HLS格式的转码后播放地址！")
            elif transcoded_url.endswith('.mp4'):
                print("✅ 成功获取MP4格式的转码后播放地址！")
        else:
            print("⚠️  未获取到转码后的播放地址")
            print("   可能原因：转码尚未完成，请稍后重试或检查转码任务状态")
    
    except Exception as err:
        print(f"\n❌ 执行失败: {err}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    main()
