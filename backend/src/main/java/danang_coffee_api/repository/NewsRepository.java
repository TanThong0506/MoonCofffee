package danang_coffee_api.repository;

import danang_coffee_api.entity.News;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import jakarta.persistence.LockModeType;

import java.util.List;
import java.util.Optional;

@Repository
public interface NewsRepository extends JpaRepository<News, Integer> {
    
    // Lấy bài viết đã Publish, sắp xếp mới nhất lên đầu (Dựa vào trường is_published trong DB)
    List<News> findByIsPublishedTrueOrderByCreatedAtDesc();
    
    // 1. Hàm lấy danh sách có phân trang (Thêm Pageable)
    Page<News> findByIsPublishedTrueOrderByCreatedAtDesc(Pageable pageable);

    interface PublishedHeadline {
        Integer getId();
        String getTitle();
    }

    @Query("select n.id as id, n.title as title from News n where n.isPublished = true order by n.createdAt desc, n.id desc")
    List<PublishedHeadline> findPublishedHeadlines();

    // 2. Hàm lấy chi tiết bài viết (chỉ lấy bài đang publish)
    Optional<News> findByIdAndIsPublishedTrue(Integer id);

    List<News> findAllByOrderByCreatedAtDescIdDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select n from News n where n.id = :id")
    Optional<News> findForUpdate(@Param("id") Integer id);
}
