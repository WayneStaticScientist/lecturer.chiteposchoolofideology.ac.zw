import axios from 'axios';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (
      error.response?.status === 401 &&
      !originalRequest?._retry &&
      !originalRequest?.url?.includes('/auth/login') &&
      !originalRequest?.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      try {
        await api.post('/auth/refresh', {});
        return api(originalRequest);
      } catch (err) {
        if (typeof window !== 'undefined') {
          document.cookie =
            'accessToken=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
          document.cookie =
            'refreshToken=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
          window.location.href = '/login';
        }
        return Promise.reject(err);
      }
    }
    return Promise.reject(error);
  }
);

export const loginUser = async (data: { email: string; password: string }) => {
  const response = await api.post('/auth/login', data);
  return response.data;
};

export const getLecturerDashboard = async () => {
  const response = await api.get('/users/me/dashboard');
  return response.data;
};

export const getLecturerOverviewStats = async () => {
  const response = await api.get('/users/dashboard/overview');
  return response.data;
};

export const getLecturerStudents = async (params?: {
  page?: number;
  limit?: number;
  q?: string;
  courseId?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
}) => {
  const response = await api.get('/users/dashboard/students', { params });
  return response.data;
};

export const getStudentAttendanceHeatmap = async (
  studentId: string,
  params?: { courseId?: string; from?: string; to?: string },
) => {
  const response = await api.get(
    `/attendance/lecturer/students/${studentId}/heatmap`,
    { params },
  );
  return response.data;
};

export const getLecturerStudentDetail = async (
  studentId: string,
  params?: { courseId?: string; year?: number },
) => {
  const response = await api.get(
    `/users/lecturer/students/${studentId}/detail`,
    { params },
  );
  return response.data;
};

export const getLecturerPerformanceAnalytics = async (params?: {
  courseId?: string;
  year?: number;
  days?: number;
}) => {
  const response = await api.get('/users/lecturer/performance', { params });
  return response.data;
};

export const getAcademicCourses = async () => {
  const response = await api.get('/academic-courses');
  return response.data;
};

export const getLecturerCourses = async () => {
  const response = await api.get('/courses/');
  return response.data;
};

export const deleteQuiz = async (quizId: string) => {
  const response = await api.delete(`/topics/quiz/${quizId}`);
  return response.data;
};

export const updateCourse = async (
  courseId: string,
  data: {
    title?: string;
    code?: string;
    description?: string;
    credits?: number;
    programCourseId?: string | null;
    weight?: number;
    attendanceWeight?: number;
    requireAllQuizzes?: boolean;
  },
) => {
  const response = await api.patch(`/courses/${courseId}`, data);
  return response.data;
};

export const deleteCourse = async (courseId: string) => {
  const response = await api.delete(`/courses/${courseId}`);
  return response.data;
};

export const updateTopic = async (
  topicId: string,
  data: { title?: string; description?: string },
) => {
  const response = await api.patch(`/topics/${topicId}`, data);
  return response.data;
};

export const updateMaterial = async (mediaId: string, data: { title: string }) => {
  const response = await api.patch(`/topics/media/${mediaId}`, data);
  return response.data;
};

export const getMediaLecturerStudents = async (
  mediaId: string,
  params?: {
    page?: number;
    limit?: number;
    q?: string;
    status?: string;
    sortBy?: string;
    sortDir?: "asc" | "desc";
  },
) => {
  const response = await api.get(`/topics/media/${mediaId}/lecturer-students`, {
    params,
  });
  return response.data;
};

export const getQuizForLecturer = async (quizId: string) => {
  const response = await api.get(`/topics/quiz/${quizId}/lecturer`);
  return response.data;
};

export const updateQuiz = async (
  quizId: string,
  data: {
    title?: string;
    durationMinutes?: number;
    shuffleQuestions?: boolean;
    shuffleOptions?: boolean;
    questions?: unknown[];
  },
) => {
  const response = await api.patch(`/topics/quiz/${quizId}`, data);
  return response.data;
};

export const getQuizAttemptLecturerReview = async (attemptId: string) => {
  const response = await api.get(`/topics/quiz-attempt/${attemptId}/lecturer-review`);
  return response.data;
};

export const resetQuizAttemptLecturer = async (attemptId: string) => {
  const response = await api.delete(`/topics/quiz-attempt/${attemptId}/lecturer-reset`);
  return response.data;
};

export const updateLiveSchedule = async (
  scheduleId: string,
  data: {
    title?: string;
    summary?: string;
    startTime?: string;
    attendanceThresholdPercent?: number;
    commentsDisabled?: boolean;
  },
) => {
  const response = await api.patch(`/live/schedule/${scheduleId}`, data);
  return response.data;
};

export const getScheduleAttendanceRoster = async (
  scheduleId: string,
  params?: { q?: string; status?: string; page?: number; limit?: number },
) => {
  const response = await api.get(`/live/schedule/${scheduleId}/attendance`, { params });
  return response.data;
};

export const markScheduleAttendanceManual = async (
  scheduleId: string,
  data: { userId: string; status: "Present" | "Absent" | "Late" },
) => {
  const response = await api.post(`/live/schedule/${scheduleId}/attendance`, data);
  return response.data;
};

export const getCourseAssignments = async (courseId: string) => {
  const response = await api.get(`/courses/${courseId}/assignments`);
  return response.data;
};

export const createCourseAssignment = async (
  courseId: string,
  data: {
    title: string;
    description?: string;
    dueDate: string;
    maxScore?: number;
    allowFileSubmission?: boolean;
  },
) => {
  const response = await api.post(`/courses/${courseId}/assignments`, data);
  return response.data;
};

export const updateCourseAssignment = async (
  assignmentId: string,
  data: {
    title?: string;
    description?: string;
    dueDate?: string;
    maxScore?: number;
    allowFileSubmission?: boolean;
  },
) => {
  const response = await api.patch(`/courses/assignments/${assignmentId}`, data);
  return response.data;
};

export const deleteCourseAssignment = async (assignmentId: string) => {
  const response = await api.delete(`/courses/assignments/${assignmentId}`);
  return response.data;
};

export const getAssignmentSubmissions = async (assignmentId: string) => {
  const response = await api.get(`/courses/assignments/${assignmentId}/submissions`);
  return response.data;
};

export const gradeAssignmentSubmission = async (
  submissionId: string,
  data: { score: number; feedback?: string },
) => {
  const response = await api.patch(`/courses/assignment-submissions/${submissionId}/grade`, data);
  return response.data;
};

export const getCourseAnnouncements = async (courseId: string) => {
  const response = await api.get(`/courses/${courseId}/announcements`);
  return response.data;
};

export const createCourseAnnouncement = async (
  courseId: string,
  data: { title: string; message: string; pinned?: boolean },
) => {
  const response = await api.post(`/courses/${courseId}/announcements`, data);
  return response.data;
};

export const updateCourseAnnouncement = async (
  announcementId: string,
  data: { title?: string; message?: string; pinned?: boolean },
) => {
  const response = await api.patch(`/courses/announcements/${announcementId}`, data);
  return response.data;
};

export const deleteCourseAnnouncement = async (announcementId: string) => {
  const response = await api.delete(`/courses/announcements/${announcementId}`);
  return response.data;
};

export const getCourseGradebook = async (courseId: string) => {
  const response = await api.get(`/courses/${courseId}/gradebook`);
  return response.data;
};

export const logout = async () => {
  const response = await api.post('/auth/logout');
  return response.data;
};

export const getTopicDetails = async (topicId: string) => {
  const response = await api.get(`/topics/${topicId}`);
  return response.data;
};

export const getTopicLecturerOverview = async (topicId: string) => {
  const response = await api.get(`/topics/${topicId}/lecturer-overview`);
  return response.data;
};

export const createLiveSchedule = async (data: any) => {
  const response = await api.post('/live/schedule', data);
  return response.data;
};

export const getCourseSchedules = async (courseId: string) => {
  const response = await api.get(`/live/course/${courseId}`);
  return response.data;
};

export const getLecturerSchedules = async (params?: {
  courseId?: string;
  status?: string;
  q?: string;
}) => {
  const response = await api.get('/live/lecturer', { params });
  return response.data;
};

export const generateLiveToken = async (scheduleId: string) => {
  const response = await api.post(`/live/token/${scheduleId}`);
  return response.data;
};

export const endLiveSchedule = async (scheduleId: string) => {
  const response = await api.post(`/live/end/${scheduleId}`);
  return response.data;
};

export const removeLiveParticipant = async (scheduleId: string, identity: string) => {
  const response = await api.post(`/live/remove-participant/${scheduleId}`, { identity });
  return response.data;
};

export const logoutUser = async () => {
  const response = await api.post('/auth/logout');
  return response.data;
};

export const getAuthMe = async () => {
  const response = await api.get('/auth/me');
  return response.data;
};

export const updateMyProfile = async (data: {
  firstName: string;
  lastName: string;
}) => {
  const response = await api.patch('/auth/me/profile', data);
  return response.data;
};

export const changeMyPassword = async (data: {
  currentPassword: string;
  newPassword: string;
  revokeOtherSessions?: boolean;
}) => {
  const response = await api.post('/auth/change-password', data);
  return response.data;
};

export const getMySessions = async () => {
  const response = await api.get('/auth/sessions');
  return response.data;
};

export const revokeMySession = async (sessionId: string) => {
  const response = await api.delete(`/auth/sessions/${sessionId}`);
  return response.data;
};

export const revokeOtherSessions = async () => {
  const response = await api.post('/auth/sessions/revoke-others');
  return response.data;
};

export const registerFcmToken = async (token: string) => {
  const response = await api.post('/notifications/fcm-token', {
    token,
    portal: 'lecturer',
  });
  return response.data;
};

export const getMyNotifications = async (params?: {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
  category?: string;
}) => {
  const response = await api.get('/notifications', { params });
  return response.data;
};

export const getNotificationDetail = async (id: string) => {
  const response = await api.get(`/notifications/${id}`);
  return response.data;
};

export const markNotificationRead = async (id: string) => {
  const response = await api.patch(`/notifications/${id}/read`);
  return response.data;
};

export const markAllNotificationsRead = async () => {
  const response = await api.patch('/notifications/read-all');
  return response.data;
};

export const getChatContacts = async () => {
  const response = await api.get('/chat/contacts');
  return response.data;
};

export const getMyChatRooms = async () => {
  const response = await api.get('/chat/rooms');
  return response.data;
};

export const createChatRoom = async (data: {
  name?: string;
  description?: string;
  type: 'course' | 'group' | 'direct';
  courseId?: string;
  participantIds?: string[];
  isCourseWide?: boolean;
}) => {
  const response = await api.post('/chat/rooms', data);
  return response.data;
};

export const getRoomMessages = async (roomId: string) => {
  const response = await api.get(`/chat/rooms/${roomId}/messages`);
  return response.data;
};

export const sendRoomMessage = async (roomId: string, content: string) => {
  const response = await api.post(`/chat/rooms/${roomId}/messages`, { content });
  return response.data;
};

export interface LivePreferencesPayload {
  disableLiveChatPopupsInPresentation?: boolean;
  notifyOnLiveMentionDuringPresentation?: boolean;
}

export const updateLivePreferences = async (data: LivePreferencesPayload) => {
  const response = await api.patch('/auth/me/preferences', data);
  return response.data as { preferences: Required<LivePreferencesPayload> };
};

export const uploadLiveChatAttachment = async (scheduleId: string, file: File) => {
  const form = new FormData();
  form.append('file', file);
  const response = await api.post(`/live/schedule/${scheduleId}/chat-upload`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data as {
    attachment: {
      url: string;
      name: string;
      mimeType: string;
      size: number;
      kind: 'image' | 'pdf' | 'doc' | 'file';
    };
  };
};

export default api;
